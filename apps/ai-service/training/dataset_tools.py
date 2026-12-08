"""
Dataset Management Tools for Streetlight Care Phase 6:
- Validates images and YOLO annotation files
- Removes exact SHA-256 and perceptual dHash near-duplicates
- Computes class distribution summary
- Performs leakage-free grouped splitting across train / val / held-out test sets
"""
import hashlib
import json
import random
import shutil
from collections import Counter, defaultdict
from pathlib import Path
from typing import Dict, List, Tuple
import cv2


def compute_dhash(img_path: Path) -> str:
    bgr = cv2.imread(str(img_path))
    if bgr is None:
        raise ValueError(f"Unreadable image: {img_path}")
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    resized = cv2.resize(gray, (9, 8), interpolation=cv2.INTER_AREA)
    diff = resized[:, 1:] > resized[:, :-1]
    val = 0
    for b in diff.flatten():
        val = (val << 1) | int(bool(b))
    return f"{val:016x}"


def validate_yolo_annotations(images_dir: Path, labels_dir: Path, num_classes: int) -> Dict[str, object]:
    image_exts = {".jpg", ".jpeg", ".png", ".webp"}
    images = [p for p in images_dir.iterdir() if p.suffix.lower() in image_exts]
    errors: List[str] = []
    class_counts: Counter = Counter()

    for img_path in images:
        label_path = labels_dir / f"{img_path.stem}.txt"
        if not label_path.exists():
            errors.append(f"Missing YOLO label file for {img_path.name}")
            continue
        lines = [l.strip() for l in label_path.read_text(encoding="utf-8").splitlines() if l.strip()]
        for ln_idx, line in enumerate(lines, start=1):
            parts = line.split()
            if len(parts) != 5:
                errors.append(f"{label_path.name}:{ln_idx} invalid column count ({len(parts)})")
                continue
            try:
                cls_id = int(parts[0])
                coords = [float(x) for x in parts[1:]]
                if cls_id < 0 or cls_id >= num_classes:
                    errors.append(f"{label_path.name}:{ln_idx} class_id {cls_id} out of range [0,{num_classes - 1}]")
                if not all(0.0 <= c <= 1.0 for c in coords):
                    errors.append(f"{label_path.name}:{ln_idx} normalized coordinates out of [0,1]")
                class_counts[cls_id] += 1
            except ValueError:
                errors.append(f"{label_path.name}:{ln_idx} non-numeric token")

    return {
        "total_images": len(images),
        "class_distribution": dict(class_counts),
        "errors": errors,
        "is_valid": len(errors) == 0,
    }


def deduplicate_images(images_dir: Path, hamming_threshold: int = 6) -> Dict[str, object]:
    """Identifies exact SHA-256 and perceptual dHash near-duplicate files."""
    seen_sha: Dict[str, Path] = {}
    kept_hashes: List[Tuple[Path, int]] = []
    duplicates: List[Dict[str, str]] = []

    for img_path in sorted(images_dir.iterdir()):
        if img_path.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
            continue
        sha = hashlib.sha256(img_path.read_bytes()).hexdigest()
        if sha in seen_sha:
            duplicates.append({"file": img_path.name, "reason": f"exact_sha256_of:{seen_sha[sha].name}"})
            continue
        seen_sha[sha] = img_path

        dhash_int = int(compute_dhash(img_path), 16)
        matched_near = None
        for existing_path, existing_hash in kept_hashes:
            dist = (dhash_int ^ existing_hash).bit_count()
            if dist <= hamming_threshold:
                matched_near = (existing_path.name, dist)
                break
        if matched_near:
            duplicates.append({"file": img_path.name, "reason": f"near_dhash_of:{matched_near[0]}_dist_{matched_near[1]}"})
            continue
        kept_hashes.append((img_path, dhash_int))

    return {"unique_count": len(kept_hashes), "duplicates": duplicates}


def split_grouped_dataset(
    records: List[Dict[str, str]],
    output_root: Path,
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
    seed: int = 42,
) -> Dict[str, int]:
    """
    Splits dataset records (`path`, `group_id` e.g. pole_id or spatial_cluster)
    so all photos of the same pole stay strictly inside one split (zero leakage).
    """
    groups: Dict[str, List[Dict[str, str]]] = defaultdict(list)
    for rec in records:
        groups[rec.get("group_id") or rec["path"]].append(rec)

    group_keys = list(groups.keys())
    rng = random.Random(seed)
    rng.shuffle(group_keys)

    n = len(group_keys)
    n_train = max(1, int(n * train_ratio)) if n >= 3 else n
    n_val = max(1, int(n * val_ratio)) if n >= 3 else 0

    splits = {
        "train": group_keys[:n_train],
        "val": group_keys[n_train : n_train + n_val],
        "test": group_keys[n_train + n_val :],
    }

    counts = {}
    for split_name, keys in splits.items():
        split_dir = output_root / split_name
        split_dir.mkdir(parents=True, exist_ok=True)
        count = 0
        for k in keys:
            for item in groups[k]:
                src = Path(item["path"])
                if src.exists():
                    shutil.copy2(src, split_dir / src.name)
                count += 1
        counts[split_name] = count

    (output_root / "split_manifest.json").write_text(json.dumps(counts, indent=2), encoding="utf-8")
    return counts
