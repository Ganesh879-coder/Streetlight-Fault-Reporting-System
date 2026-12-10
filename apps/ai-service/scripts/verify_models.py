"""
Validates local ONNX model artifacts against models/MODEL_MANIFEST.json before
container startup or deployment without triggering model downloads.
"""
import hashlib
import json
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"


def verify_all() -> None:
    manifest_path = MODELS_DIR / "MODEL_MANIFEST.json"
    if not manifest_path.exists():
        raise FileNotFoundError(f"MODEL_MANIFEST.json not found at {manifest_path}")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    models = manifest.get("models", [])
    if not models:
        raise ValueError("No models listed in MODEL_MANIFEST.json")

    for entry in models:
        fname = entry.get("onnx_file") or entry.get("artifact_file")
        expected_sha = str(entry.get("sha256", "")).lower()
        target = MODELS_DIR / str(fname)
        if not target.exists():
            raise FileNotFoundError(
                f"Missing model binary {target.name}. Run scripts/prepare_models.py or supply verified artifact."
            )
        h = hashlib.sha256()
        with open(target, "rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        actual_sha = h.hexdigest().lower()
        if actual_sha != expected_sha:
            raise ValueError(f"Checksum mismatch for {target.name}: expected {expected_sha}, got {actual_sha}")
        print(f"[OK] Verified {target.name} ({target.stat().st_size} bytes, SHA-256={actual_sha})")


if __name__ == "__main__":
    try:
        verify_all()
    except Exception as exc:
        print(f"[ERROR] Model verification failed: {exc}", file=sys.stderr)
        sys.exit(1)
