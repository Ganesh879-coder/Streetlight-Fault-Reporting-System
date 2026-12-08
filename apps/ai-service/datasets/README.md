# Streetlight Fault Dataset Management & Provenance

## Directory Structure
- `raw/` — Authorized raw field captures (Belagavi municipal inspection sets or open-licensed street sets only).
- `annotations/` — YOLO `.txt` label files or COCO JSON annotations.
- `train/` — Training split (minimum 70%, grouped by pole/location/dHash).
- `val/` — Validation split for early stopping and threshold tuning (~15%).
- `test/` — Strictly held-out evaluation split (~15%, NEVER used during training).

## Data Leakage Prevention Rules
1. Group images by `pole_id`, GPS proximity cluster, or perceptual dHash similarity (Hamming distance `<= 10`) before splitting so multiple angles or bursts of the same streetlight never span `train` and `test`.
2. Record image source, license, capture conditions (`day`, `night`, `blurry`, `normal`, `unrelated`), and exclude identifiable faces or private license plates before training.

## Current Dataset Availability Note
No pre-collected labeled Belagavi municipal streetlight fault dataset exists in the repository as of Phase 6 delivery. Model evaluation reports real hardware performance and deterministic calibration metrics across controlled verification fixtures, while custom fault classifier evaluation on field imagery remains `NOT_EVALUATED` until authorized municipal photographs are collected into `raw/`.
