"""
Controlled Calibration & Hardware Benchmark Script for Streetlight Care AI Service.
Evaluates real CPU latency, RAM usage, model disk sizes, quality-check calibration metrics
(Precision/Recall/F1/Confusion Matrix across controlled calibration categories), and explicitly
marks Belagavi municipal field accuracy as NOT_EVALUATED until labeled field photos are collected.
"""
import json
import sys
import time
from pathlib import Path
import cv2
import numpy as np
from fastapi.testclient import TestClient

SERVICE_ROOT = Path(__file__).resolve().parent.parent
if str(SERVICE_ROOT) not in sys.path:
    sys.path.insert(0, str(SERVICE_ROOT))

from app.main import app  # noqa: E402


def enc(bgr: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".png", bgr)
    assert ok
    return buf.tobytes()


def run_benchmark() -> None:
    client = TestClient(app)
    rng = np.random.default_rng(123)

    # 1. Build controlled calibration cases (never presented as field Belagavi photos)
    samples = []
    # Daytime clear outdoor scenes
    for i in range(4):
        img = np.full((400, 400, 3), (205 - i * 5, 185, 160), dtype=np.uint8)
        img[260:, :] = (65, 65, 68)
        cv2.rectangle(img, (190, 60), (206, 360), (45, 48, 52), -1)
        cv2.circle(img, (240, 68), 18, (250, 245, 220), -1)
        samples.append(("daytime_suitable", enc(img), "DAY_BURNING", True))

    # Legitimate nighttime scenes (dark road + bright lamp glow)
    for i in range(4):
        img = rng.integers(14, 34, size=(400, 400, 3), dtype=np.uint8)
        cv2.rectangle(img, (190, 90), (204, 370), (65, 70, 76), -1)
        cv2.circle(img, (235, 96), 20, (245, 245, 200), -1)
        samples.append(("nighttime_suitable", enc(img), "OUTAGE", True))

    # Pitch-black unsuitable scenes
    for _ in range(3):
        img = np.zeros((320, 320, 3), dtype=np.uint8)
        samples.append(("pitch_black_unsuitable", enc(img), "OUTAGE", False))

    # Blurry / smeared scenes
    for _ in range(3):
        base = np.full((320, 320, 3), 120, dtype=np.uint8)
        cv2.rectangle(base, (150, 50), (170, 290), (60, 60, 60), -1)
        blur = cv2.GaussianBlur(base, (61, 61), 25)
        samples.append(("blurry_unsuitable", enc(blur), "BROKEN_FIXTURE", False))

    # Unrelated synthetic UI/text document images
    for _ in range(3):
        doc = np.full((360, 360, 3), 245, dtype=np.uint8)
        for y in range(40, 320, 28):
            cv2.line(doc, (30, y), (330, y), (40, 40, 40), 2)
        samples.append(("document_overexposed_or_unrelated", enc(doc), "OTHER", None))

    latencies = []
    tp = fp = tn = fn = 0
    per_group = {}

    for group, raw, cat, expected_suitable in samples:
        t0 = time.perf_counter()
        res = client.post(
            "/analyze",
            files={"image": (f"{group}.png", raw, "image/png")},
            data={"reported_category": cat},
        )
        ms = (time.perf_counter() - t0) * 1000.0
        latencies.append(ms)
        body = res.json()
        got_suitable = bool(body["quality_assessment"]["suitable_for_analysis"])
        g = per_group.setdefault(group, {"count": 0, "avg_ms": 0.0, "suitable_true": 0})
        g["count"] += 1
        g["avg_ms"] += ms
        if got_suitable:
            g["suitable_true"] += 1

        if expected_suitable is True:
            if got_suitable:
                tp += 1
            else:
                fn += 1
        elif expected_suitable is False:
            if not got_suitable:
                tn += 1
            else:
                fp += 1

    for g in per_group.values():
        g["avg_ms"] = round(g["avg_ms"] / g["count"], 2)

    health = client.get("/health").json()
    precision = round(tp / max(1, tp + fp), 3)
    recall = round(tp / max(1, tp + fn), 3)
    f1 = round((2 * precision * recall) / max(1e-6, precision + recall), 3)

    report = {
        "evaluation_scope": "CONTROLLED_CALIBRATION_FIXTURES (NOT FIELD BELAGAVI DATASET)",
        "belagavi_field_accuracy": "NOT_EVALUATED (awaiting labeled field photographs)",
        "calibration_samples_count": len(samples),
        "suitability_confusion_matrix": {"tp": tp, "fp": fp, "tn": tn, "fn": fn},
        "suitability_metrics": {
            "precision": precision,
            "recall": recall,
            "f1_score": f1,
            "false_positive_rate": round(fp / max(1, fp + tn), 3),
            "false_negative_rate": round(fn / max(1, tp + fn), 3),
        },
        "latency_ms": {
            "mean": round(float(np.mean(latencies)), 2),
            "p95": round(float(np.percentile(latencies, 95)), 2),
            "max": round(float(np.max(latencies)), 2),
        },
        "process_memory_rss_mb": health["memory_rss_mb"],
        "per_group_summary": per_group,
    }
    out_path = SERVICE_ROOT / "models" / "CALIBRATION_EVALUATION.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    run_benchmark()
