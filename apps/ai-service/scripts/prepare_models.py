"""
Downloads and exports lightweight CPU-optimized pretrained vision models to ONNX format
for the Streetlight Care local AI service, recording exact sources, licenses, sizes,
SHA-256 checksums, and supported/unsupported class scopes into models/MODEL_MANIFEST.json.
"""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
import torch
import torchvision
from torchvision.models import mobilenet_v3_small, MobileNet_V3_Small_Weights
from torchvision.models.detection import (
    ssdlite320_mobilenet_v3_large,
    SSDLite320_MobileNet_V3_Large_Weights,
)


BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def export_models() -> None:
    manifest_models = []

    # 1. MobileNetV3-Small (ImageNet-1K scene & context classification)
    print("[1/2] Exporting MobileNetV3-Small (ImageNet-1K) to ONNX...")
    cls_weights = MobileNet_V3_Small_Weights.IMAGENET1K_V1
    cls_model = mobilenet_v3_small(weights=cls_weights).eval()
    cls_onnx_path = MODELS_DIR / "mobilenet_v3_small_imagenet.onnx"
    dummy_cls = torch.randn(1, 3, 224, 224)

    torch.onnx.export(
        cls_model,
        dummy_cls,
        str(cls_onnx_path),
        input_names=["input"],
        output_names=["logits"],
        dynamic_axes={"input": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=18,
        dynamo=False,
    )
    cls_labels = cls_weights.meta.get("categories", [])
    (MODELS_DIR / "imagenet_labels.json").write_text(json.dumps(cls_labels, indent=2), encoding="utf-8")

    manifest_models.append(
        {
            "model_key": "mobilenet_v3_small_imagenet",
            "model_name": "MobileNetV3-Small (ImageNet-1K)",
            "model_version": "torchvision-IMAGENET1K_V1-onnx",
            "architecture": "MobileNetV3-Small",
            "task": "SCENE_CONTEXT_CLASSIFICATION",
            "onnx_file": cls_onnx_path.name,
            "labels_file": "imagenet_labels.json",
            "file_size_bytes": cls_onnx_path.stat().st_size,
            "sha256": sha256_file(cls_onnx_path),
            "license": "BSD-3-Clause (PyTorch / TorchVision)",
            "source": "torchvision.models.mobilenet_v3_small (MobileNet_V3_Small_Weights.IMAGENET1K_V1)",
            "supported_classes": ["1000 ImageNet scene/object classes (spotlight, street_sign, pole, traffic_light, unrelated scenes)"],
            "unsupported_classes": [
                "streetlight_fault_outage_proof",
                "streetlight_fault_flickering",
                "energized_wiring_detection",
                "belagavi_custom_pole_damage",
            ],
            "evaluation_status": "CALIBRATED_FOR_SCENE_AND_UNRELATED_FILTERING_ONLY",
        }
    )

    # 2. SSDLite320-MobileNetV3-Large (COCO 91-class object detection)
    print("[2/2] Exporting SSDLite320-MobileNetV3-Large (COCO) to ONNX...")
    det_weights = SSDLite320_MobileNet_V3_Large_Weights.COCO_V1
    det_model = ssdlite320_mobilenet_v3_large(weights=det_weights).eval()
    det_onnx_path = MODELS_DIR / "ssdlite320_mobilenet_v3_large_coco.onnx"
    dummy_det = torch.randn(1, 3, 320, 320)
    coco_labels = det_weights.meta.get("categories", [])
    (MODELS_DIR / "coco_labels.json").write_text(json.dumps(coco_labels, indent=2), encoding="utf-8")

    # Export backbone + SSD regression/classification cleanly or full forward
    class SsdOnnxWrapper(torch.nn.Module):
        def __init__(self, m):
            super().__init__()
            self.m = m

        def forward(self, x):
            out = self.m(x)
            return out[0]["boxes"], out[0]["scores"], out[0]["labels"]

    detector_backend = "onnxruntime"
    try:
        wrapped = SsdOnnxWrapper(det_model).eval()
        torch.onnx.export(
            wrapped,
            dummy_det,
            str(det_onnx_path),
            input_names=["images"],
            output_names=["boxes", "scores", "labels"],
            opset_version=18,
            dynamo=False,
        )
    except Exception as exc:
        print(f"   ONNX export fallback notice ({exc}); saving TorchScript mobile/CPU artifact cleanly...")
        detector_backend = "torchscript_cpu"
        det_ts_path = MODELS_DIR / "ssdlite320_mobilenet_v3_large_coco.pt"
        scripted = torch.jit.script(det_model)
        scripted.save(str(det_ts_path))
        det_onnx_path = det_ts_path

    manifest_models.append(
        {
            "model_key": "ssdlite320_mobilenet_v3_large_coco",
            "model_name": "SSDLite320-MobileNetV3-Large (COCO)",
            "model_version": "torchvision-COCO_V1",
            "architecture": "SSDLite320-MobileNetV3-Large",
            "runtime_backend": detector_backend,
            "task": "OBJECT_DETECTION_COCO",
            "artifact_file": det_onnx_path.name,
            "labels_file": "coco_labels.json",
            "file_size_bytes": det_onnx_path.stat().st_size,
            "sha256": sha256_file(det_onnx_path),
            "license": "BSD-3-Clause (PyTorch / TorchVision) + CC-BY-4.0 (COCO classes)",
            "source": "torchvision.models.detection.ssdlite320_mobilenet_v3_large (COCO_V1)",
            "supported_classes": ["traffic light", "person", "car", "truck", "motorcycle", "bicycle", "bus"],
            "unsupported_classes": [
                "streetlight_pole",
                "damaged_pole",
                "fallen_pole",
                "missing_fixture",
                "exposed_wiring",
            ],
            "evaluation_status": "NOT_EVALUATED_ON_BELAGAVI_POLE_DATASET",
        }
    )

    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "torch_version": torch.__version__,
        "torchvision_version": torchvision.__version__,
        "models": manifest_models,
        "custom_model_drop_in_path": "models/streetlight_custom.onnx",
        "custom_model_status": "NOT_TRAINED (awaiting authorized Belagavi labeled streetlight dataset)",
    }
    (MODELS_DIR / "MODEL_MANIFEST.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print("[DONE] Model export & MODEL_MANIFEST.json written cleanly.")


if __name__ == "__main__":
    export_models()
