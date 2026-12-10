import os
from pathlib import Path
from pydantic import BaseModel


BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"


class QualityThresholds(BaseModel):
    min_width_px: int = int(os.getenv("AI_MIN_WIDTH_PX", "96"))
    min_height_px: int = int(os.getenv("AI_MIN_HEIGHT_PX", "96"))
    recommended_min_px: int = int(os.getenv("AI_RECOMMENDED_MIN_PX", "320"))
    blur_laplacian_min: float = float(os.getenv("AI_BLUR_LAPLACIAN_MIN", "45.0"))
    pitch_black_mean_max: float = float(os.getenv("AI_PITCH_BLACK_MEAN_MAX", "8.0"))
    dark_night_mean_max: float = float(os.getenv("AI_DARK_NIGHT_MEAN_MAX", "65.0"))
    overexposed_mean_min: float = float(os.getenv("AI_OVEREXPOSED_MEAN_MIN", "235.0"))
    overexposed_ratio_max: float = float(os.getenv("AI_OVEREXPOSED_RATIO_MAX", "0.55"))
    night_highlight_p99_min: float = float(os.getenv("AI_NIGHT_HIGHLIGHT_P99_MIN", "120.0"))
    max_file_size_bytes: int = int(os.getenv("AI_MAX_IMAGE_BYTES", str(10 * 1024 * 1024)))
    max_image_pixels: int = int(os.getenv("AI_MAX_IMAGE_PIXELS", "24000000"))
    max_dimension_px: int = int(os.getenv("AI_MAX_DIMENSION_PX", "8192"))


class Settings(BaseModel):
    environment: str = os.getenv("AI_ENV", os.getenv("NODE_ENV", "development")).lower()
    host: str = os.getenv("AI_SERVICE_HOST", "127.0.0.1")
    port: int = int(os.getenv("PORT", os.getenv("AI_SERVICE_PORT", "8001")))
    shared_secret: str = os.getenv("AI_SERVICE_SHARED_SECRET", "")
    models_dir: Path = Path(os.getenv("AI_MODELS_DIR", str(MODELS_DIR)))
    object_score_threshold: float = float(os.getenv("AI_OBJECT_SCORE_THRESHOLD", "0.35"))
    scene_confidence_threshold: float = float(os.getenv("AI_SCENE_SCORE_THRESHOLD", "0.18"))
    max_concurrent_inference: int = max(1, int(os.getenv("MAX_CONCURRENT_INFERENCE", "2")))
    quality: QualityThresholds = QualityThresholds()


settings = Settings()
