import io
import os
import sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from fastapi.testclient import TestClient

SERVICE_ROOT = Path(__file__).resolve().parent.parent
if str(SERVICE_ROOT) not in sys.path:
    sys.path.insert(0, str(SERVICE_ROOT))

from app.main import app  # noqa: E402
from app.config import settings  # noqa: E402


client = TestClient(app)


def _encode_png(bgr: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".png", bgr)
    assert ok
    return buf.tobytes()


def _make_daytime_pole_scene(w: int = 480, h: int = 480) -> bytes:
    img = np.full((h, w, 3), (210, 190, 165), dtype=np.uint8)
    # Dark asphalt ground
    img[int(h * 0.65) :, :] = (65, 65, 68)
    # Crisp vertical metal streetlight pole & arm
    cv2.rectangle(img, (232, 80), (248, 430), (50, 52, 56), -1)
    cv2.rectangle(img, (232, 80), (320, 96), (55, 58, 62), -1)
    cv2.ellipse(img, (318, 102), (24, 10), 0, 0, 360, (255, 250, 210), -1)
    return _encode_png(img)


def _make_legitimate_night_scene(w: int = 480, h: int = 480) -> bytes:
    # Dark ambient road (~brightness 22) WITH illuminated lamp spot (p99 >= 240)
    rng = np.random.default_rng(42)
    img = rng.integers(14, 34, size=(h, w, 3), dtype=np.uint8)
    cv2.rectangle(img, (234, 110), (246, 440), (70, 74, 80), -1)
    cv2.circle(img, (275, 115), 22, (245, 245, 210), -1)
    cv2.circle(img, (275, 115), 48, (110, 110, 85), 3)
    return _encode_png(img)


def _make_pitch_black_image() -> bytes:
    img = np.zeros((320, 320, 3), dtype=np.uint8)
    return _encode_png(img)


def _make_overexposed_image() -> bytes:
    img = np.full((320, 320, 3), 252, dtype=np.uint8)
    return _encode_png(img)


def _make_blurry_image() -> bytes:
    sharp = cv2.imdecode(np.frombuffer(_make_daytime_pole_scene(), np.uint8), cv2.IMREAD_COLOR)
    blur = cv2.GaussianBlur(sharp, (51, 51), 22)
    return _encode_png(blur)


def test_health_and_models_ready():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["models_loaded"] is True

    mod_res = client.get("/models")
    assert mod_res.status_code == 200
    mods = mod_res.json()["manifest"]["models"]
    assert len(mods) == 2
    assert "streetlight_pole" in mod_res.json()["unsupported_domain_classes"]


def test_quality_checks_and_legitimate_night_preservation():
    # Nighttime street scene must remain suitable_for_analysis=True
    night_res = client.post("/quality-check", files={"image": ("night.png", _make_legitimate_night_scene(), "image/png")})
    assert night_res.status_code == 200
    q_night = night_res.json()["quality_assessment"]
    assert q_night["brightness_level"] == "DARK_NIGHT"
    assert q_night["is_legitimate_night_scene"] is True
    assert q_night["suitable_for_analysis"] is True

    # Pitch black fails suitability cleanly
    black_res = client.post("/quality-check", files={"image": ("black.png", _make_pitch_black_image(), "image/png")})
    assert black_res.status_code == 200
    assert black_res.json()["quality_assessment"]["brightness_level"] == "PITCH_BLACK"
    assert black_res.json()["quality_assessment"]["suitable_for_analysis"] is False

    # Blurry flags blur warning and recommends additional evidence
    blur_res = client.post("/quality-check", files={"image": ("blur.png", _make_blurry_image(), "image/png")})
    assert blur_res.status_code == 200
    q_blur = blur_res.json()["quality_assessment"]
    assert q_blur["blur_level"] == "BLURRY"
    assert q_blur["additional_evidence_recommended"] is True

    # Overexposed flagged properly
    over_res = client.post("/quality-check", files={"image": ("over.png", _make_overexposed_image(), "image/png")})
    assert over_res.status_code == 200
    assert over_res.json()["quality_assessment"]["brightness_level"] == "OVEREXPOSED"


def test_invalid_images_and_security_guards():
    # Corrupt payload
    corrupt_res = client.post("/analyze", files={"image": ("bad.png", b"not-an-image-at-all-1234", "image/png")})
    assert corrupt_res.status_code == 400
    assert corrupt_res.json()["error"]["code"] == "CORRUPTED_IMAGE"

    # Tiny resolution rejected as unsuitable (not HTTP crash)
    tiny = _encode_png(np.full((48, 48, 3), 120, dtype=np.uint8))
    tiny_res = client.post("/analyze", files={"image": ("tiny.png", tiny, "image/png")})
    assert tiny_res.status_code == 200
    assert tiny_res.json()["predicted_class"] == "INSUFFICIENT_EVIDENCE"

    # Oversized payload rejected with HTTP 413
    oversized = b"x" * (settings.quality.max_file_size_bytes + 1)
    big_res = client.post("/analyze", files={"image": ("huge.png", oversized, "image/png")})
    assert big_res.status_code == 413
    assert big_res.json()["error"]["code"] == "FILE_TOO_LARGE"

    # Checksum validation rejects corrupted manifest checksum cleanly
    from app.detectors.onnx_detector import vision_engine
    import pytest as _pytest
    orig_manifest = vision_engine.manifest
    try:
        vision_engine.manifest = {"models": [{"model_key": "mobilenet_v3_small_imagenet", "sha256": "0" * 64}]}
        with _pytest.raises(ValueError, match="SHA-256 mismatch"):
            vision_engine._verify_manifest_checksum(
                vision_engine.models_dir / "mobilenet_v3_small_imagenet.onnx",
                "mobilenet_v3_small_imagenet",
            )
    finally:
        vision_engine.manifest = orig_manifest

    # Shared-secret protection enforcement when configured & fail-closed in production without secret
    orig_secret = settings.shared_secret
    orig_env = settings.environment
    settings.shared_secret = "unit-test-secret"
    try:
        unauth = client.post("/quality-check", files={"image": ("ok.png", _make_daytime_pole_scene(), "image/png")})
        assert unauth.status_code == 401
        auth = client.post(
            "/quality-check",
            files={"image": ("ok.png", _make_daytime_pole_scene(), "image/png")},
            headers={"X-AI-Service-Token": "unit-test-secret"},
        )
        assert auth.status_code == 200

        # In production without shared_secret, endpoint fails closed with 503
        settings.environment = "production"
        settings.shared_secret = ""
        misconfigured = client.post("/quality-check", files={"image": ("ok.png", _make_daytime_pole_scene(), "image/png")})
        assert misconfigured.status_code == 503
    finally:
        settings.shared_secret = orig_secret
        settings.environment = orig_env


def test_real_onnx_inference_and_honest_limitations():
    res = client.post(
        "/analyze",
        files={"image": ("day_pole.png", _make_daytime_pole_scene(), "image/png")},
        data={"reported_category": "FLICKERING", "description": "Lamp flickers at dusk"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["provider_name"] == "real-local-onnx-cv-v1"
    assert body["inference_duration_ms"] >= 0
    assert len(body["perceptual_dhash"]) == 16
    assert len(body["scene_predictions"]) == 5
    # Single still image cannot prove flickering
    assert body["predicted_class"] == "UNKNOWN"
    assert any("flicker" in u.lower() for u in body["uncertainty_reasons"])
    assert "exposed_wiring" in body["unsupported_classes"]

    # High-risk fault category marks UNSUPPORTED_CLASS + POSSIBLE_VISIBLE_HAZARD without faking bbox
    haz = client.post(
        "/analyze",
        files={"image": ("wire.png", _make_daytime_pole_scene(), "image/png")},
        data={"reported_category": "EXPOSED_WIRING", "description": "Loose cables near pole base"},
    )
    assert haz.status_code == 200
    hbody = haz.json()
    assert hbody["predicted_class"] == "UNSUPPORTED_CLASS"
    assert hbody["assessment_outcome"] == "POSSIBLE_VISIBLE_HAZARD"
    assert any("approach" in l.lower() or "touch" in l.lower() for l in hbody["limitations"])


def test_download_models_manifest_verification(tmp_path):
    import hashlib
    import http.server
    import importlib.util
    import json
    import threading
    import pytest

    script_path = Path(__file__).resolve().parents[1] / "scripts" / "download_models.py"
    spec = importlib.util.spec_from_file_location("download_models", script_path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    serve_dir = tmp_path / "remote"
    serve_dir.mkdir()
    sample_a = b"onnx-test-artifact-a-v1"
    sample_b = b"onnx-test-artifact-b-v2"
    (serve_dir / "model_a.onnx").write_bytes(sample_a)
    (serve_dir / "model_b.onnx").write_bytes(sample_b)

    target_dir = tmp_path / "models"
    target_dir.mkdir()
    manifest = {
        "models": [
            {
                "onnx_file": "model_a.onnx",
                "file_size_bytes": len(sample_a),
                "sha256": hashlib.sha256(sample_a).hexdigest(),
            },
            {
                "artifact_file": "model_b.onnx",
                "file_size_bytes": len(sample_b),
                "sha256": hashlib.sha256(sample_b).hexdigest(),
            },
        ]
    }
    (target_dir / "MODEL_MANIFEST.json").write_text(json.dumps(manifest), encoding="utf-8")

    # Missing URL without local models must fail fast with actionable error
    with pytest.raises(FileNotFoundError, match="MODEL_ARTIFACT_BASE_URL"):
        mod.ensure_models(models_dir=target_dir, base_url="")

    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(serve_dir), **kwargs)

        def log_message(self, format, *args):
            pass

    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    try:
        mod.ensure_models(models_dir=target_dir, base_url=f"http://127.0.0.1:{port}")
        assert (target_dir / "model_a.onnx").read_bytes() == sample_a
        assert (target_dir / "model_b.onnx").read_bytes() == sample_b

        # Tampered checksum on remote server must be rejected and not overwrite target
        (serve_dir / "model_a.onnx").write_bytes(b"corrupted-binary-stream")
        (target_dir / "model_a.onnx").unlink()
        with pytest.raises(ValueError, match="mismatch"):
            mod.ensure_models(models_dir=target_dir, base_url=f"http://127.0.0.1:{port}")
        assert not (target_dir / "model_a.onnx").exists()
    finally:
        httpd.shutdown()
        httpd.server_close()
