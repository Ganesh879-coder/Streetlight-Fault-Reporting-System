# Lightweight Linux CPU-only production runtime for Streetlight Care AI Service
# Note: Excludes PyTorch/TorchVision/ONNX-export packages (~2+ GB) to fit stateless 512MB-1GB containers.

FROM python:3.12-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /build

COPY requirements-docker.txt ./requirements-docker.txt
RUN pip install --no-cache-dir --prefix=/install -r requirements-docker.txt

FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    AI_ENV=production \
    AI_SERVICE_HOST=0.0.0.0 \
    PORT=8001 \
    MAX_CONCURRENT_INFERENCE=2

RUN useradd --create-home --shell /bin/bash appuser

WORKDIR /app

COPY --from=builder /install /usr/local
COPY app ./app
COPY scripts/verify_models.py ./scripts/verify_models.py
COPY models ./models

# Verify ONNX artifacts exist and match MODEL_MANIFEST.json SHA-256 checksums at image build time
# Optional build arg MODEL_ARTIFACT_BASE_URL can supply prebuilt *.onnx files for Git-only deployments.
ARG MODEL_ARTIFACT_BASE_URL=""
RUN python -c "import os, pathlib, urllib.request; \
    base = os.environ.get('MODEL_ARTIFACT_BASE_URL', '').rstrip('/'); \
    mdir = pathlib.Path('models'); \
    files = ['mobilenet_v3_small_imagenet.onnx', 'ssdlite320_mobilenet_v3_large_coco.onnx']; \
    [urllib.request.urlretrieve(f'{base}/{f}', mdir / f) for f in files if base and not (mdir / f).exists()]" \
    && python scripts/verify_models.py

USER appuser

EXPOSE 8001

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8001} --workers 1"]
