import io
from typing import Any, Dict, Tuple
import cv2
import numpy as np
from PIL import Image, ExifTags, UnidentifiedImageError

from app.config import settings


class ImageValidationError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "WEBP"}


def validate_and_decode_image(raw_bytes: bytes) -> Tuple[np.ndarray, Image.Image, str, Dict[str, Any]]:
    """
    Validates file size, magic bytes/header format, decompression bomb limits,
    and decodes the image into both a BGR OpenCV ndarray and RGB PIL Image.
    """
    if not raw_bytes or len(raw_bytes) < 12:
        raise ImageValidationError("INVALID_IMAGE", "Uploaded payload is empty or too small to be a valid image.")

    if len(raw_bytes) > settings.quality.max_file_size_bytes:
        raise ImageValidationError(
            "FILE_TOO_LARGE",
            f"Image exceeds maximum allowed size of {settings.quality.max_file_size_bytes} bytes.",
            status_code=413,
        )

    # Guard against decompression bombs before decoding full pixel buffer
    Image.MAX_IMAGE_PIXELS = settings.quality.max_image_pixels
    try:
        with Image.open(io.BytesIO(raw_bytes)) as probe:
            img_format = (probe.format or "").upper()
            if img_format not in ALLOWED_PIL_FORMATS:
                raise ImageValidationError(
                    "UNSUPPORTED_FORMAT",
                    f"Unsupported image format '{img_format or 'UNKNOWN'}'. Allowed: JPEG, PNG, WEBP.",
                )
            width, height = probe.size
            if width <= 0 or height <= 0:
                raise ImageValidationError("INVALID_DIMENSIONS", "Image has zero or invalid dimensions.")
            if width > settings.quality.max_dimension_px or height > settings.quality.max_dimension_px:
                raise ImageValidationError(
                    "DIMENSIONS_TOO_LARGE",
                    f"Image dimensions ({width}x{height}) exceed safe limit ({settings.quality.max_dimension_px}px).",
                    status_code=413,
                )
            if width * height > settings.quality.max_image_pixels:
                raise ImageValidationError(
                    "PIXEL_LIMIT_EXCEEDED",
                    "Image pixel count exceeds maximum safe processing limit.",
                    status_code=413,
                )

            exif_summary = _extract_safe_exif_summary(probe)
            rgb_pil = probe.convert("RGB")
    except Image.DecompressionBombError:
        raise ImageValidationError(
            "DECOMPRESSION_BOMB",
            "Image rejected by decompression-bomb protection limit.",
            status_code=413,
        )
    except UnidentifiedImageError:
        raise ImageValidationError("CORRUPTED_IMAGE", "Unable to identify valid JPEG/PNG/WEBP image stream.")
    except ImageValidationError:
        raise
    except Exception:
        raise ImageValidationError("CORRUPTED_IMAGE", "Failed to decode uploaded image cleanly.")

    rgb_array = np.array(rgb_pil, dtype=np.uint8)
    bgr_array = cv2.cvtColor(rgb_array, cv2.COLOR_RGB2BGR)
    return bgr_array, rgb_pil, img_format, exif_summary


def _extract_safe_exif_summary(pil_img: Image.Image) -> Dict[str, Any]:
    """
    Extracts non-identifying metadata indicators (presence, timestamp, GPS tag, camera model string)
    only as supporting signals — never treating missing EXIF as proof of manipulation.
    """
    summary: Dict[str, Any] = {
        "has_exif": False,
        "has_gps_tag": False,
        "has_capture_timestamp": False,
        "camera_make_present": False,
    }
    try:
        raw_exif = pil_img.getexif()
        if not raw_exif or len(raw_exif) == 0:
            return summary
        summary["has_exif"] = True
        tag_map = {ExifTags.TAGS.get(k, str(k)): v for k, v in raw_exif.items()}
        if "Make" in tag_map or "Model" in tag_map:
            summary["camera_make_present"] = True
        if "DateTimeOriginal" in tag_map or "DateTime" in tag_map:
            summary["has_capture_timestamp"] = True
        # GPSInfo tag ID = 34853
        if 34853 in raw_exif or "GPSInfo" in tag_map:
            summary["has_gps_tag"] = True
    except Exception:
        pass
    return summary


def compute_dhash_hex(bgr_img: np.ndarray) -> str:
    """
    Computes a true 64-bit grayscale difference hash (9x8 downsampled) for JPEG, PNG, and WEBP.
    """
    gray = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2GRAY)
    resized = cv2.resize(gray, (9, 8), interpolation=cv2.INTER_AREA)
    diff = resized[:, 1:] > resized[:, :-1]
    bits = diff.flatten()
    val = 0
    for b in bits:
        val = (val << 1) | int(bool(b))
    return f"{val:016x}"
