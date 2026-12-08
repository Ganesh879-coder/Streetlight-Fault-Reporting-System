import os
from typing import Optional
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import JSONResponse
import uvicorn

from app.config import settings
from app.detectors.onnx_detector import UNSUPPORTED_STREETLIGHT_CLASSES, vision_engine
from app.preprocessing.image_loader import ImageValidationError, validate_and_decode_image
from app.services.fault_assessor import run_full_assessment
from app.services.quality_analyzer import analyze_image_quality

app = FastAPI(
    title="Streetlight Care Local AI Service",
    version="1.0.0",
    docs_url="/docs",
    redoc_url=None,
)


def _verify_internal_token(x_ai_service_token: Optional[str]) -> None:
    expected = settings.shared_secret
    if expected and x_ai_service_token != expected:
        raise HTTPException(status_code=401, detail="Invalid AI service authentication token.")


def _get_process_memory_mb() -> float:
    try:
        import ctypes
        from ctypes import wintypes

        class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
            _fields_ = [
                ("cb", wintypes.DWORD),
                ("PageFaultCount", wintypes.DWORD),
                ("PeakWorkingSetSize", ctypes.c_size_t),
                ("WorkingSetSize", ctypes.c_size_t),
                ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                ("QuotaPagedPoolUsage", ctypes.c_size_t),
                ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                ("PagefileUsage", ctypes.c_size_t),
                ("PeakPagefileUsage", ctypes.c_size_t),
            ]

        counters = PROCESS_MEMORY_COUNTERS()
        counters.cb = ctypes.sizeof(counters)
        kernel32 = ctypes.windll.kernel32
        psapi = ctypes.windll.psapi
        kernel32.GetCurrentProcess.restype = wintypes.HANDLE
        psapi.GetProcessMemoryInfo.argtypes = [
            wintypes.HANDLE,
            ctypes.POINTER(PROCESS_MEMORY_COUNTERS),
            wintypes.DWORD,
        ]
        psapi.GetProcessMemoryInfo.restype = wintypes.BOOL
        hproc = kernel32.GetCurrentProcess()
        if psapi.GetProcessMemoryInfo(hproc, ctypes.byref(counters), counters.cb):
            return round(counters.WorkingSetSize / (1024 * 1024), 2)
    except Exception:
        pass
    return 0.0


@app.exception_handler(ImageValidationError)
async def handle_image_validation_error(_request, exc: ImageValidationError):
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "error": {"code": exc.code, "message": exc.message}},
    )


@app.get("/health")
async def health():
    ready = vision_engine.is_ready()
    return {
        "status": "ok" if ready else "degraded",
        "service": "streetlight-care-ai-service",
        "models_loaded": ready,
        "load_error": vision_engine.load_error,
        "bind_host": settings.host,
        "port": settings.port,
        "memory_rss_mb": _get_process_memory_mb(),
    }


@app.get("/models")
async def models_info(x_ai_service_token: Optional[str] = Header(default=None)):
    _verify_internal_token(x_ai_service_token)
    return {
        "ready": vision_engine.is_ready(),
        "manifest": vision_engine.manifest,
        "unsupported_domain_classes": UNSUPPORTED_STREETLIGHT_CLASSES,
    }


@app.post("/quality-check")
async def quality_check(
    image: UploadFile = File(...),
    x_ai_service_token: Optional[str] = Header(default=None),
):
    _verify_internal_token(x_ai_service_token)
    raw = await image.read()
    bgr_img, _, img_format, exif_summary = validate_and_decode_image(raw)
    quality = analyze_image_quality(bgr_img, img_format)
    return {"quality_assessment": quality.model_dump(), "exif_summary": exif_summary}


@app.post("/detect-objects")
async def detect_objects(
    image: UploadFile = File(...),
    x_ai_service_token: Optional[str] = Header(default=None),
):
    _verify_internal_token(x_ai_service_token)
    raw = await image.read()
    bgr_img, _, _, _ = validate_and_decode_image(raw)
    detections, duration_ms = vision_engine.detect_objects(bgr_img)
    return {
        "detected_objects": [d.model_dump() for d in detections],
        "unsupported_classes": UNSUPPORTED_STREETLIGHT_CLASSES,
        "inference_duration_ms": duration_ms,
        "model_version": "SSDLite320-MobileNetV3-Large (torchvision-COCO_V1)",
    }


@app.post("/analyze")
async def analyze(
    image: UploadFile = File(...),
    reported_category: Optional[str] = Form(default=None),
    description: Optional[str] = Form(default=None),
    x_ai_service_token: Optional[str] = Header(default=None),
):
    _verify_internal_token(x_ai_service_token)
    raw = await image.read()
    bgr_img, _, img_format, exif_summary = validate_and_decode_image(raw)
    quality = analyze_image_quality(bgr_img, img_format)
    result = run_full_assessment(
        bgr_img=bgr_img,
        quality=quality,
        exif_summary=exif_summary,
        reported_category=reported_category,
        description=description,
    )
    return result.model_dump()


if __name__ == "__main__":
    uvicorn.run(
        "app.main:app",
        host=os.getenv("AI_SERVICE_HOST", "127.0.0.1"),
        port=int(os.getenv("AI_SERVICE_PORT", "8001")),
        reload=False,
    )
