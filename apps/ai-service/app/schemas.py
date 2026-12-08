from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class ImageQualityResponse(BaseModel):
    quality_score: float = Field(..., ge=0.0, le=1.0)
    width_px: int
    height_px: int
    format: str
    brightness_mean: float
    brightness_level: Literal["PITCH_BLACK", "DARK_NIGHT", "NORMAL", "OVEREXPOSED"]
    blur_score: float
    blur_level: Literal["SHARP", "ACCEPTABLE", "BLURRY"]
    compression_score: float = Field(..., ge=0.0, le=1.0)
    is_legitimate_night_scene: bool
    suitable_for_analysis: bool
    warnings: List[str] = Field(default_factory=list)
    additional_evidence_recommended: bool = False


class BoundingBoxSchema(BaseModel):
    x: float = Field(..., ge=0.0, le=1.0)
    y: float = Field(..., ge=0.0, le=1.0)
    width: float = Field(..., ge=0.0, le=1.0)
    height: float = Field(..., ge=0.0, le=1.0)
    x_min_px: float
    y_min_px: float
    x_max_px: float
    y_max_px: float


class DetectedObjectSchema(BaseModel):
    class_name: str
    canonical_category: str
    bbox: BoundingBoxSchema
    score: float = Field(..., ge=0.0, le=1.0)
    model_name: str
    model_version: str
    is_exact_streetlight_class: bool = False


class AnalyzeRequestMetadata(BaseModel):
    reported_category: Optional[str] = None
    description: Optional[str] = None
    report_code: Optional[str] = None
    capture_context: Optional[str] = None


class FullAnalysisResponse(BaseModel):
    provider_name: str = "real-local-onnx-cv-v1"
    model_name: str
    model_version: str
    analyzed_at: str
    inference_duration_ms: float
    suitable_for_analysis: bool
    streetlight_present: Literal["YES", "NO", "UNCERTAIN"]
    reported_category: Optional[str] = None
    predicted_class: str
    visible_categories: List[str] = Field(default_factory=list)
    visual_severity: Literal["LOW", "MEDIUM", "HIGH", "UNKNOWN"]
    model_score: Optional[float] = Field(None, ge=0.0, le=1.0)
    assessment_outcome: Literal[
        "LIKELY_RELEVANT",
        "NEEDS_MANUAL_REVIEW",
        "POSSIBLE_DUPLICATE",
        "INSUFFICIENT_EVIDENCE",
        "POSSIBLE_VISIBLE_HAZARD",
        "ANALYSIS_UNAVAILABLE",
    ]
    quality_assessment: ImageQualityResponse
    detected_objects: List[DetectedObjectSchema] = Field(default_factory=list)
    unsupported_classes: List[str] = Field(default_factory=list)
    observations: List[str] = Field(default_factory=list)
    limitations: List[str] = Field(default_factory=list)
    uncertainty_reasons: List[str] = Field(default_factory=list)
    recommended_action: str
    perceptual_dhash: str
    exif_summary: Dict[str, Any] = Field(default_factory=dict)
    scene_predictions: List[Dict[str, Any]] = Field(default_factory=list)
    optical_cues: Dict[str, Any] = Field(default_factory=dict)
