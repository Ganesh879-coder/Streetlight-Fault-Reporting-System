"""
Ensures all ONNX model binaries listed in models/MODEL_MANIFEST.json are present
and SHA-256 verified during cloud Docker builds (when *.onnx files are excluded
from Git). Downloads missing files from MODEL_ARTIFACT_BASE_URL atomically and
rejects any artifact that fails checksum or size verification.
"""
import hashlib
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
BASE_DIR = SCRIPT_DIR.parent
DEFAULT_MODELS_DIR = BASE_DIR / "models"


def _sha256_file(file_path: Path) -> str:
    h = hashlib.sha256()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest().lower()


def ensure_models(models_dir: Path = DEFAULT_MODELS_DIR, base_url: str | None = None) -> None:
    manifest_path = models_dir / "MODEL_MANIFEST.json"
    if not manifest_path.exists():
        raise FileNotFoundError(f"MODEL_MANIFEST.json not found at {manifest_path}")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    models = manifest.get("models", [])
    if not models:
        raise ValueError("No models listed in MODEL_MANIFEST.json")

    resolved_base = (base_url if base_url is not None else os.environ.get("MODEL_ARTIFACT_BASE_URL", "")).strip().rstrip("/")

    for entry in models:
        fname = str(entry.get("onnx_file") or entry.get("artifact_file") or "").strip()
        if not fname:
            raise ValueError("Model manifest entry missing onnx_file / artifact_file")

        expected_sha = str(entry.get("sha256", "")).lower().strip()
        expected_size = entry.get("file_size_bytes")
        target = models_dir / fname

        if target.exists():
            actual_sha = _sha256_file(target)
            if actual_sha == expected_sha:
                print(f"[OK] Local model verified: {fname} ({target.stat().st_size} bytes)")
                continue
            print(f"[WARN] Existing {fname} failed checksum (expected {expected_sha}, got {actual_sha}); re-fetching...")

        if not resolved_base:
            raise FileNotFoundError(
                f"Missing model binary {fname}. Set Docker build arg MODEL_ARTIFACT_BASE_URL to an anonymous HTTPS base URL hosting the verified .onnx artifacts."
            )

        parsed = urllib.parse.urlparse(resolved_base)
        if parsed.scheme not in ("https", "http") or not parsed.netloc:
            raise ValueError(f"Invalid MODEL_ARTIFACT_BASE_URL scheme/host: {resolved_base}")

        artifact_url = f"{resolved_base}/{urllib.parse.quote(fname)}"
        tmp_path = models_dir / f".{fname}.download.tmp"
        print(f"[Download] Fetching {fname} from {resolved_base}...")

        req = urllib.request.Request(
            artifact_url,
            headers={"User-Agent": "StreetlightCare-ModelFetcher/1.0"},
        )
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                if getattr(resp, "status", 200) != 200:
                    raise RuntimeError(f"HTTP {resp.status} downloading {fname}")
                with open(tmp_path, "wb") as out:
                    while True:
                        chunk = resp.read(65536)
                        if not chunk:
                            break
                        out.write(chunk)
        except Exception:
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)
            raise

        actual_size = tmp_path.stat().st_size
        if expected_size is not None and actual_size != int(expected_size):
            tmp_path.unlink(missing_ok=True)
            raise ValueError(
                f"Size mismatch for {fname}: expected {expected_size} bytes, downloaded {actual_size} bytes"
            )

        actual_sha = _sha256_file(tmp_path)
        if actual_sha != expected_sha:
            tmp_path.unlink(missing_ok=True)
            raise ValueError(
                f"SHA-256 checksum mismatch for {fname}: expected {expected_sha}, got {actual_sha}"
            )

        tmp_path.replace(target)
        print(f"[OK] Downloaded & verified {fname} ({actual_size} bytes, SHA-256={actual_sha})")


if __name__ == "__main__":
    try:
        ensure_models()
    except Exception as exc:
        print(f"[ERROR] Docker model preparation failed: {exc}", file=sys.stderr)
        sys.exit(1)
