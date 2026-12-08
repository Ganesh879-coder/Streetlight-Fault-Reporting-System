from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import cv2
import numpy as np

from app.detectors.onnx_detector import UNSUPPORTED_STREETLIGHT_CLASSES, vision_engine
from app.preprocessing.image_loader import compute_dhash_hex
from app.schemas import FullAnalysisResponse, ImageQualityResponse


OUTDOOR_STREET_IMAGENET_KEYWORDS = {
    "traffic light",
    "street sign",
    "spotlight",
    "pole",
    "beacon",
    "lamp",
    "lampshade",
    "torch",
    "flagpole",
    "cab",
    "minivan",
    "moving van",
    "police van",
    "motor scooter",
    "racer",
    "car wheel",
    "bridge",
    "viaduct",
    "suspension bridge",
    "traffic",
    "park bench",
}

STRONGLY_UNRELATED_KEYWORDS = {
    "menu",
    "envelope",
    "book jacket",
    "crossword puzzle",
    "comic book",
    "web site",
    "laptop",
    "notebook",
    "desktop computer",
    "monitor",
    "cellular telephone",
    "ipod",
    "coffee mug",
    "plate",
    "pizza",
    "cheeseburger",
    "dog",
    "cat",
    "golden retriever",
    "tabby",
}


def extract_optical_cues(bgr_img: np.ndarray) -> Dict[str, Any]:
    """
    Deterministic OpenCV optical and geometric cues used strictly alongside ONNX models
    to assess illumination peaks, daytime vs nighttime sky context, and vertical pole edges.
    """
    gray = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape

    # Bright luminaire-like hotspots (normalized local bright spots in upper 70% of image)
    upper = gray[: max(1, int(h * 0.75)), :]
    bright_pixels_ratio = float(np.mean(upper >= 220))
    hsv = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2HSV)
    upper_s = hsv[: max(1, int(h * 0.45)), :, 1]
    upper_v = hsv[: max(1, int(h * 0.45)), :, 2]
    # Bright bluish/white sky cue (non-nighttime scene)
    daylight_sky_ratio = float(np.mean((upper_v >= 135) & (upper_s <= 110)))

    # Vertical/near-vertical edges for mast/pole cue without fabricating bboxes
    edges = cv2.Canny(gray, 60, 160)
    lines = cv2.HoughLinesP(edges, 1, np.pi / 180, threshold=50, minLineLength=max(24, int(h * 0.18)), maxLineGap=12)
    vertical_line_count = 0
    tilted_line_count = 0
    if lines is not None:
        for line in lines[:80]:
            coords = np.asarray(line).reshape(-1)
            if len(coords) < 4:
                continue
            x1, y1, x2, y2 = int(coords[0]), int(coords[1]), int(coords[2]), int(coords[3])
            dx = abs(x2 - x1)
            dy = abs(y2 - y1)
            if dy >= dx * 3 and dy >= h * 0.15:
                vertical_line_count += 1
            elif dx > dy * 0.4 and dy > dx * 0.7 and (dx + dy) >= h * 0.2:
                tilted_line_count += 1

    return {
        "upper_bright_ratio": round(bright_pixels_ratio, 4),
        "daylight_sky_ratio": round(daylight_sky_ratio, 4),
        "vertical_pole_edge_cues": vertical_line_count,
        "diagonal_tilt_edge_cues": tilted_line_count,
    }


def run_full_assessment(
    bgr_img: np.ndarray,
    quality: ImageQualityResponse,
    exif_summary: Dict[str, Any],
    reported_category: Optional[str] = None,
    description: Optional[str] = None,
) -> FullAnalysisResponse:
    dhash = compute_dhash_hex(bgr_img)
    cues = extract_optical_cues(bgr_img)

    scene_preds, cls_ms = vision_engine.classify_scene(bgr_img)
    detected_objects, det_ms = vision_engine.detect_objects(bgr_img)
    total_ms = round(cls_ms + det_ms, 2)

    observations: List[str] = []
    limitations: List[str] = [
        "Pretrained COCO/ImageNet ONNX models do not include native classes for streetlight poles, fallen poles, or exposed wiring; visual findings are advisory only.",
        "A single photograph cannot confirm intermittent electrical flickering, bulb burnout under daylight conditions, or whether visible wires are energized.",
        "Never approach or touch fallen poles or exposed wiring. Await qualified municipal electrical staff.",
    ]
    uncertainty_reasons: List[str] = []

    top_label = scene_preds[0]["label"].lower() if scene_preds else ""
    top_score = float(scene_preds[0]["score"]) if scene_preds else 0.0

    # Scene relevance vs unrelated scene check
    has_outdoor_coco = any(
        d.canonical_category in ("LIGHTING_FIXTURE_CANDIDATE", "STREET_INFRASTRUCTURE", "SCENE_CONTEXT")
        for d in detected_objects
    )
    has_street_imagenet = any(
        any(kw in p["label"].lower() for kw in OUTDOOR_STREET_IMAGENET_KEYWORDS) and p["score"] >= 0.08
        for p in scene_preds
    )
    is_strongly_unrelated = (
        not has_outdoor_coco
        and not has_street_imagenet
        and any(kw in top_label for kw in STRONGLY_UNRELATED_KEYWORDS)
        and top_score >= 0.35
    )

    if not quality.suitable_for_analysis:
        streetlight_present = "UNCERTAIN"
        predicted_class = "INSUFFICIENT_EVIDENCE"
        visible_categories: List[str] = []
        visual_severity = "UNKNOWN"
        assessment_outcome = "INSUFFICIENT_EVIDENCE"
        model_score = top_score if top_score > 0 else None
        observations.extend(quality.warnings)
        uncertainty_reasons.append("Image failed minimum resolution, darkness, or sharpness suitability thresholds.")
        recommended_action = "REQUEST_ADDITIONAL_EVIDENCE"
    elif is_strongly_unrelated:
        streetlight_present = "NO"
        predicted_class = "UNRELATED_IMAGE"
        visible_categories = []
        visual_severity = "UNKNOWN"
        assessment_outcome = "NEEDS_MANUAL_REVIEW"
        model_score = round(top_score, 4)
        observations.append(
            f"Scene classifier matched non-streetlight category '{scene_preds[0]['label']}' (raw score {top_score:.2f})."
        )
        uncertainty_reasons.append("Uploaded photograph appears unrelated to outdoor street lighting infrastructure.")
        recommended_action = "MANUAL_REVIEW_FOR_RELEVANCE"
    else:
        has_fixture_candidate = any(d.canonical_category == "LIGHTING_FIXTURE_CANDIDATE" for d in detected_objects)
        if has_fixture_candidate or has_street_imagenet or cues["vertical_pole_edge_cues"] >= 2:
            streetlight_present = "YES" if (has_fixture_candidate or has_street_imagenet) else "UNCERTAIN"
        else:
            streetlight_present = "UNCERTAIN"

        # Determine honest predicted_class vs reported_category without fabricating unsupported claims
        rep_upper = (reported_category or "").upper()
        visible_categories = []
        visual_severity = "LOW"
        model_score = round(max([d.score for d in detected_objects] + [top_score, 0.0]), 4) or None

        if quality.is_legitimate_night_scene:
            observations.append(
                f"Nighttime lighting context recognized (mean brightness {quality.brightness_mean:.1f}, localized highlights present)."
            )

        if has_fixture_candidate:
            observations.append(
                "COCO detector localized an overhead lighting/traffic-fixture candidate bounding box."
            )
        if cues["vertical_pole_edge_cues"] >= 2:
            observations.append(
                f"OpenCV geometry detected {cues['vertical_pole_edge_cues']} vertical mast/pole structural edge cues."
            )

        # Evaluate context carefully against known optical limitations
        if rep_upper == "DAY_BURNING" and quality.brightness_level == "NORMAL" and cues["upper_bright_ratio"] >= 0.015 and cues["daylight_sky_ratio"] >= 0.2:
            predicted_class = "DAY_BURNING"
            visible_categories = ["DAY_BURNING"]
            visual_severity = "MEDIUM"
            assessment_outcome = "LIKELY_RELEVANT"
            observations.append("Bright localized upper-frame light emission observed within a daylight sky backdrop.")
            uncertainty_reasons.append("Solar glare/reflection must be distinguished from an energized lamp by a human reviewer.")
            recommended_action = "VERIFY_AND_ASSIGN"
        elif rep_upper == "OUTAGE" and quality.brightness_level == "DARK_NIGHT" and cues["upper_bright_ratio"] < 0.004:
            predicted_class = "OUTAGE"
            visible_categories = ["OUTAGE"]
            visual_severity = "MEDIUM"
            assessment_outcome = "NEEDS_MANUAL_REVIEW"
            observations.append("Nighttime photograph shows minimal upper-frame luminaire illumination consistent with an unlit lamp.")
            uncertainty_reasons.append("A dark lamp in a still photograph may be due to feeder schedule or framing rather than fault.")
            recommended_action = "VERIFY_NIGHT_OUTAGE_MANUALLY"
        elif rep_upper in ("EXPOSED_WIRING", "POLE_DAMAGE", "BROKEN_FIXTURE"):
            predicted_class = "UNSUPPORTED_CLASS"
            visible_categories = []
            visual_severity = "HIGH" if rep_upper in ("EXPOSED_WIRING", "POLE_DAMAGE") else "MEDIUM"
            assessment_outcome = "POSSIBLE_VISIBLE_HAZARD" if rep_upper in ("EXPOSED_WIRING", "POLE_DAMAGE") else "NEEDS_MANUAL_REVIEW"
            observations.append(
                f"Citizen reported high-priority visual/structural fault ({rep_upper}); specialist class weights are not yet trained on this node."
            )
            uncertainty_reasons.append(
                f"Installed COCO/ImageNet ONNX models do not explicitly label '{rep_upper}'; human inspection is mandatory."
            )
            recommended_action = "PRIORITY_HUMAN_SAFETY_INSPECTION"
        elif rep_upper == "FLICKERING":
            predicted_class = "UNKNOWN"
            visible_categories = []
            visual_severity = "LOW"
            assessment_outcome = "NEEDS_MANUAL_REVIEW"
            uncertainty_reasons.append("Single still image cannot capture temporal flickering or intermittent voltage cycling.")
            recommended_action = "HUMAN_VERIFICATION_OR_VIDEO_NEEDED"
        else:
            predicted_class = "UNKNOWN" if streetlight_present != "NO" else "UNRELATED_IMAGE"
            visible_categories = []
            visual_severity = "LOW"
            assessment_outcome = "LIKELY_RELEVANT" if has_outdoor_coco or has_street_imagenet else "NEEDS_MANUAL_REVIEW"
            if streetlight_present == "UNCERTAIN":
                uncertainty_reasons.append("No confident COCO street-fixture box found; scene context uncertain.")
            recommended_action = "MANUAL_VERIFICATION"

        if quality.blur_level == "BLURRY":
            uncertainty_reasons.append("Photo blur limits fine inspection of brackets, luminaire glass, or junction wiring.")

    return FullAnalysisResponse(
        provider_name="real-local-onnx-cv-v1",
        model_name="MobileNetV3-Small + SSDLite320-MobileNetV3-Large + OpenCV",
        model_version="v1.0-onnx-coco-imagenet-cv",
        analyzed_at=datetime.now(timezone.utc).isoformat(),
        inference_duration_ms=total_ms,
        suitable_for_analysis=quality.suitable_for_analysis,
        streetlight_present=streetlight_present,
        reported_category=reported_category,
        predicted_class=predicted_class,
        visible_categories=visible_categories,
        visual_severity=visual_severity,
        model_score=model_score,
        assessment_outcome=assessment_outcome,
        quality_assessment=quality,
        detected_objects=detected_objects,
        unsupported_classes=UNSUPPORTED_STREETLIGHT_CLASSES,
        observations=observations,
        limitations=limitations,
        uncertainty_reasons=uncertainty_reasons,
        recommended_action=recommended_action,
        perceptual_dhash=dhash,
        exif_summary=exif_summary,
        scene_predictions=scene_preds,
        optical_cues=cues,
    )
