import hashlib
import json
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import cv2
import numpy as np
import onnxruntime as ort

from app.config import settings
from app.schemas import BoundingBoxSchema, DetectedObjectSchema


IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 3, 1, 1)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 3, 1, 1)

COCO_RELEVANT_STREET_CLASSES = {
    "traffic light": "LIGHTING_FIXTURE_CANDIDATE",
    "stop sign": "STREET_INFRASTRUCTURE",
    "fire hydrant": "STREET_INFRASTRUCTURE",
    "parking meter": "STREET_INFRASTRUCTURE",
    "person": "SCENE_CONTEXT",
    "bicycle": "SCENE_CONTEXT",
    "car": "SCENE_CONTEXT",
    "motorcycle": "SCENE_CONTEXT",
    "bus": "SCENE_CONTEXT",
    "truck": "SCENE_CONTEXT",
}

UNSUPPORTED_STREETLIGHT_CLASSES = [
    "streetlight_pole",
    "damaged_pole",
    "fallen_pole",
    "missing_fixture",
    "exposed_wiring",
]


class OnnxVisionEngine:
    def __init__(self, models_dir: Optional[Path] = None) -> None:
        self.models_dir = models_dir or settings.models_dir
        self.manifest: Dict[str, Any] = {}
        self.cls_session: Optional[ort.InferenceSession] = None
        self.det_session: Optional[ort.InferenceSession] = None
        self.custom_session: Optional[ort.InferenceSession] = None
        self.imagenet_labels: List[str] = []
        self.coco_labels: List[str] = []
        self.load_error: Optional[str] = None
        self._load_models()

    def _verify_manifest_checksum(self, file_path: Path, model_key: str) -> None:
        expected_entry = next(
            (m for m in self.manifest.get("models", []) if m.get("model_key") == model_key),
            None,
        )
        expected_sha = expected_entry.get("sha256") if expected_entry else None
        if not expected_sha:
            raise ValueError(f"Missing SHA-256 manifest entry for {model_key}")
        h = hashlib.sha256()
        with open(file_path, "rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        actual_sha = h.hexdigest()
        if actual_sha.lower() != str(expected_sha).lower():
            raise ValueError(
                f"SHA-256 mismatch for {file_path.name}: expected {expected_sha}, got {actual_sha}"
            )

    def _load_models(self) -> None:
        manifest_path = self.models_dir / "MODEL_MANIFEST.json"
        if not manifest_path.exists():
            self.load_error = f"MODEL_MANIFEST.json missing at {manifest_path}"
            return

        try:
            self.manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            opts = ort.SessionOptions()
            opts.intra_op_num_threads = 2
            opts.inter_op_num_threads = 1

            cls_path = self.models_dir / "mobilenet_v3_small_imagenet.onnx"
            cls_labels_path = self.models_dir / "imagenet_labels.json"
            if cls_path.exists() and cls_labels_path.exists():
                self._verify_manifest_checksum(cls_path, "mobilenet_v3_small_imagenet")
                self.cls_session = ort.InferenceSession(
                    str(cls_path), sess_options=opts, providers=["CPUExecutionProvider"]
                )
                self.imagenet_labels = json.loads(cls_labels_path.read_text(encoding="utf-8"))

            det_path = self.models_dir / "ssdlite320_mobilenet_v3_large_coco.onnx"
            det_labels_path = self.models_dir / "coco_labels.json"
            if det_path.exists() and det_labels_path.exists():
                self._verify_manifest_checksum(det_path, "ssdlite320_mobilenet_v3_large_coco")
                self.det_session = ort.InferenceSession(
                    str(det_path), sess_options=opts, providers=["CPUExecutionProvider"]
                )
                self.coco_labels = json.loads(det_labels_path.read_text(encoding="utf-8"))

            custom_path = self.models_dir / "streetlight_custom.onnx"
            if custom_path.exists():
                self.custom_session = ort.InferenceSession(
                    str(custom_path), sess_options=opts, providers=["CPUExecutionProvider"]
                )
        except Exception as exc:
            self.load_error = str(exc)

    def is_ready(self) -> bool:
        return self.cls_session is not None and self.det_session is not None

    def classify_scene(self, bgr_img: np.ndarray, top_k: int = 5) -> Tuple[List[Dict[str, Any]], float]:
        if self.cls_session is None:
            return [], 0.0

        t0 = time.perf_counter()
        rgb = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2RGB)
        resized = cv2.resize(rgb, (224, 224), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255.0
        chw = np.transpose(resized, (2, 0, 1))[None, ...]
        normalized = (chw - IMAGENET_MEAN) / IMAGENET_STD

        input_name = self.cls_session.get_inputs()[0].name
        logits = self.cls_session.run(None, {input_name: normalized})[0][0]
        exp_scores = np.exp(logits - np.max(logits))
        probs = exp_scores / np.sum(exp_scores)

        top_indices = np.argsort(probs)[::-1][:top_k]
        preds: List[Dict[str, Any]] = []
        for idx in top_indices:
            label = self.imagenet_labels[idx] if idx < len(self.imagenet_labels) else f"class_{int(idx)}"
            preds.append({"label": label, "score": round(float(probs[idx]), 4)})

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return preds, round(elapsed_ms, 2)

    def detect_objects(
        self, bgr_img: np.ndarray, score_threshold: Optional[float] = None
    ) -> Tuple[List[DetectedObjectSchema], float]:
        if self.det_session is None:
            return [], 0.0

        thresh = score_threshold if score_threshold is not None else settings.object_score_threshold
        t0 = time.perf_counter()
        orig_h, orig_w = bgr_img.shape[:2]

        rgb = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2RGB)
        resized = cv2.resize(rgb, (320, 320), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255.0
        tensor = np.transpose(resized, (2, 0, 1))[None, ...]

        input_name = self.det_session.get_inputs()[0].name
        outputs = self.det_session.run(None, {input_name: tensor})
        # Output tuple from SsdOnnxWrapper: (boxes [N, 4], scores [N], labels [N])
        boxes, scores, labels = outputs[0], outputs[1], outputs[2]

        detections: List[DetectedObjectSchema] = []
        for box, score, label_id in zip(boxes, scores, labels):
            s = float(score)
            if s < thresh:
                continue
            lid = int(label_id)
            raw_name = self.coco_labels[lid] if 0 <= lid < len(self.coco_labels) else f"coco_{lid}"
            if raw_name == "__background__" or raw_name.startswith("coco_"):
                continue

            x1_320, y1_320, x2_320, y2_320 = [float(v) for v in box]
            nx1 = max(0.0, min(1.0, x1_320 / 320.0))
            ny1 = max(0.0, min(1.0, y1_320 / 320.0))
            nx2 = max(0.0, min(1.0, x2_320 / 320.0))
            ny2 = max(0.0, min(1.0, y2_320 / 320.0))
            if nx2 <= nx1 or ny2 <= ny1:
                continue

            canonical = COCO_RELEVANT_STREET_CLASSES.get(raw_name, "GENERAL_OBJECT")
            detections.append(
                DetectedObjectSchema(
                    class_name=raw_name,
                    canonical_category=canonical,
                    bbox=BoundingBoxSchema(
                        x=round(nx1, 4),
                        y=round(ny1, 4),
                        width=round(nx2 - nx1, 4),
                        height=round(ny2 - ny1, 4),
                        x_min_px=round(nx1 * orig_w, 1),
                        y_min_px=round(ny1 * orig_h, 1),
                        x_max_px=round(nx2 * orig_w, 1),
                        y_max_px=round(ny2 * orig_h, 1),
                    ),
                    score=round(s, 4),
                    model_name="SSDLite320-MobileNetV3-Large (COCO)",
                    model_version="torchvision-COCO_V1",
                    is_exact_streetlight_class=False,
                )
            )

        detections.sort(key=lambda d: d.score, reverse=True)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return detections[:20], round(elapsed_ms, 2)


vision_engine = OnnxVisionEngine()
