# Streetlight Care Local Python AI Service

FastAPI + OpenCV + ONNX Runtime CPU microservice running on `127.0.0.1:8001` for genuine image quality inspection, perceptual hashing, scene context classification (`MobileNetV3-Small`), and COCO object localization (`SSDLite320-MobileNetV3-Large`).

## Fresh Clone Setup & Reproducible Model Preparation

Large `.onnx` model binaries and `.venv/` are excluded from Git tracking. On a fresh clone:

1. **Create a Python virtual environment and install pinned dependencies:**
   - **CPU Inference Runtime only** (once `.onnx` models are present in `models/`):
     ```powershell
     cd apps\ai-service
     python -m venv .venv
     .venv\Scripts\pip.exe install -r requirements.txt
     ```
   - **Export / Training extras** (to download & export both ONNX models or train custom models):
     ```powershell
     .venv\Scripts\pip.exe install -r requirements-train.txt
     ```

2. **Generate both ONNX models and `models/MODEL_MANIFEST.json`:**
   ```powershell
   .venv\Scripts\python.exe scripts\prepare_models.py
   ```
   Startup automatically verifies each `.onnx` file's SHA-256 checksum against `models/MODEL_MANIFEST.json` and loads CPU-only `CPUExecutionProvider` sessions.

3. **Start the localhost AI microservice:**
   ```powershell
   .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
   ```

## Licenses & Provenance

- **Service Code (`app/`):** Project repository license (internal academic/civic project code).
- **Pretrained Model Weights (`MobileNetV3-Small`, `SSDLite320-MobileNetV3-Large`):** BSD-3-Clause (PyTorch / TorchVision `IMAGENET1K_V1` & `COCO_V1`).
- **Label Taxonomy / Dataset Terms:** ImageNet-1K research terms (`imagenet_labels.json`) and COCO CC-BY-4.0 annotations (`coco_labels.json`). General COCO/ImageNet labels do **not** natively include streetlight fault classes (`damaged_pole`, `fallen_pole`, `exposed_wiring`, `missing_fixture`).

## Endpoints (Localhost & Optional Shared-Secret Protected)
- `GET /health` — Service readiness, model load status, checksum validation status, and process memory RSS.
- `GET /models` — Active model manifest, licenses, SHA-256 checksums, supported and unsupported domain classes.
- `POST /quality-check` — Deterministic OpenCV blur, brightness, nighttime-luminaire contrast, compression, and pixel limits.
- `POST /detect-objects` — ONNX Runtime object bounding boxes (`traffic light` proxy & outdoor scene context; never fabricates unsupported classes).
- `POST /analyze` — Unified quality, ONNX inference, optical cues, safe EXIF summary, and honest uncertainty guidance.
