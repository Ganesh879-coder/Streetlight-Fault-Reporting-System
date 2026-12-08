import cv2
import numpy as np

from app.config import settings
from app.schemas import ImageQualityResponse


def analyze_image_quality(bgr_img: np.ndarray, img_format: str) -> ImageQualityResponse:
    """
    Deterministic OpenCV photographic quality analysis calibrated to avoid falsely
    rejecting legitimate nighttime streetlight photographs.
    """
    th = settings.quality
    height_px, width_px = bgr_img.shape[:2]
    gray = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2GRAY)

    # 1. Blur evaluation (variance of Laplacian)
    blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    if blur_score < th.blur_laplacian_min:
        blur_level = "BLURRY"
    elif blur_score < th.blur_laplacian_min * 2.5:
        blur_level = "ACCEPTABLE"
    else:
        blur_level = "SHARP"

    # 2. Brightness & legitimate nighttime awareness
    brightness_mean = float(np.mean(gray))
    p99 = float(np.percentile(gray, 99))
    overexposed_ratio = float(np.mean(gray >= 245))
    dark_ratio = float(np.mean(gray <= 35))

    is_legitimate_night_scene = False
    if brightness_mean <= th.pitch_black_mean_max and p99 < 40.0:
        brightness_level = "PITCH_BLACK"
    elif brightness_mean <= th.dark_night_mean_max:
        brightness_level = "DARK_NIGHT"
        # Nighttime street scene with visible lamp/background gradient or light highlights
        if p99 >= th.night_highlight_p99_min or float(np.std(gray)) >= 14.0:
            is_legitimate_night_scene = True
    elif brightness_mean >= th.overexposed_mean_min or overexposed_ratio >= th.overexposed_ratio_max:
        brightness_level = "OVEREXPOSED"
    else:
        brightness_level = "NORMAL"

    # 3. Compression blockiness indicator (compare 8x8 block boundary diffs vs internal diffs)
    compression_score = _estimate_blockiness(gray)

    warnings = []
    if width_px < th.min_width_px or height_px < th.min_height_px:
        warnings.append(
            f"Very low resolution ({width_px}x{height_px}); minimum {th.min_width_px}x{th.min_height_px} required."
        )
    elif min(width_px, height_px) < th.recommended_min_px:
        warnings.append(
            f"Low resolution ({width_px}x{height_px}); capturing closer or at >=320px helps verification."
        )

    if blur_level == "BLURRY":
        warnings.append(f"Image appears blurry (sharpness score {blur_score:.1f} < {th.blur_laplacian_min:.1f}).")

    if brightness_level == "PITCH_BLACK":
        warnings.append("Image is almost completely black with minimal visible detail.")
    elif brightness_level == "DARK_NIGHT":
        if is_legitimate_night_scene:
            warnings.append("Nighttime low-light scene preserved for analysis; glare or dark regions may reduce clarity.")
        else:
            warnings.append("Dark photograph with low structural contrast; additional illuminated framing may help.")
    elif brightness_level == "OVEREXPOSED":
        warnings.append("Image appears heavily overexposed / washed out.")

    if compression_score > 0.7:
        warnings.append("High compression artifacts detected; details near wiring or fixtures may be degraded.")

    # Resolution & pitch-black / extreme blur determine hard suitability
    suitable_for_analysis = True
    if width_px < th.min_width_px or height_px < th.min_height_px:
        suitable_for_analysis = False
    if brightness_level == "PITCH_BLACK":
        suitable_for_analysis = False
    if blur_score < (th.blur_laplacian_min * 0.25) and not is_legitimate_night_scene:
        suitable_for_analysis = False

    # Aggregate deterministic quality score (0.0 to 1.0)
    res_factor = min(1.0, min(width_px, height_px) / float(th.recommended_min_px))
    blur_factor = min(1.0, blur_score / float(th.blur_laplacian_min * 2.2))
    if brightness_level == "PITCH_BLACK":
        light_factor = 0.08
    elif brightness_level == "OVEREXPOSED":
        light_factor = 0.35
    elif brightness_level == "DARK_NIGHT":
        light_factor = 0.78 if is_legitimate_night_scene else 0.45
    else:
        light_factor = 1.0
    comp_factor = max(0.3, 1.0 - (compression_score * 0.5))

    quality_score = round(
        max(0.0, min(1.0, (0.25 * res_factor + 0.35 * blur_factor + 0.25 * light_factor + 0.15 * comp_factor))),
        3,
    )

    additional_evidence_recommended = (
        not suitable_for_analysis
        or blur_level == "BLURRY"
        or brightness_level in ("PITCH_BLACK", "OVEREXPOSED")
        or (brightness_level == "DARK_NIGHT" and not is_legitimate_night_scene)
        or min(width_px, height_px) < th.recommended_min_px
    )

    return ImageQualityResponse(
        quality_score=quality_score,
        width_px=width_px,
        height_px=height_px,
        format=img_format,
        brightness_mean=round(brightness_mean, 2),
        brightness_level=brightness_level,
        blur_score=round(blur_score, 2),
        blur_level=blur_level,
        compression_score=round(compression_score, 3),
        is_legitimate_night_scene=is_legitimate_night_scene,
        suitable_for_analysis=suitable_for_analysis,
        warnings=warnings,
        additional_evidence_recommended=additional_evidence_recommended,
    )


def _estimate_blockiness(gray: np.ndarray) -> float:
    h, w = gray.shape
    if h < 24 or w < 24:
        return 0.0
    g = gray.astype(np.float32)
    horiz_diff = np.abs(np.diff(g, axis=1))
    boundary_cols = np.arange(7, w - 1, 8)
    if len(boundary_cols) == 0:
        return 0.0
    b_mean = float(np.mean(horiz_diff[:, boundary_cols]))
    all_mean = float(np.mean(horiz_diff)) + 1e-5
    ratio = b_mean / all_mean
    # Normalize ratio (>1.4 suggests strong 8x8 block boundaries)
    return float(max(0.0, min(1.0, (ratio - 1.0) / 0.8)))
