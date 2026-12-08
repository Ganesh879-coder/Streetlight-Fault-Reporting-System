# Phase 6 — Real Local AI Integration & Intelligent Streetlight Fault Detection Specification

- **Project:** Streetlight Care — Belagavi City (Study Area: Macche)
- **Development Branch:** `feat/phase6-real-ai-integration`
- **Base Verified Commit:** `ba0ed1de69b2390e824353bc364eaf5a9e11fb88` (`master`)

---

## 1. Architecture Overview

Phase 6 integrates a local CPU Python computer-vision and ONNX Runtime inference microservice (`apps/ai-service` on `127.0.0.1:8001`) with the existing Express REST API (`apps/api`), PostgreSQL 16.2 database, React/Vite UI (`apps/web`), and private evidence vault (`storage/private/`).

- **Resilience & Manual Verification Guarantee:** Residents can always stage photos and submit complaints even when `apps/ai-service` is offline or timed out. Under `AI_PROVIDER_MODE=REAL_LOCAL`, connectivity failures degrade cleanly to `ANALYSIS_UNAVAILABLE` (`MANUAL_VERIFICATION`) and **never** fabricate mock predictions.
- **Decision Support Authority:** AI predictions, COCO object bounding boxes, quality advisories, and perceptual duplicate similarity signals are strictly advisory. Human Municipal Administrators remain the final verification authority.

---

## 2. Local Python AI Microservice & Models (`apps/ai-service/`)

### Runtime Modules
- `app/main.py`: FastAPI + Uvicorn service (`127.0.0.1:8001`) exposing `GET /health`, `GET /models`, `POST /quality-check`, `POST /detect-objects`, and `POST /analyze`.
- `app/preprocessing/image_loader.py`: Decodes uploaded JPEG/PNG/WEBP byte buffers in memory, enforces payload size & Pillow `DecompressionBombError` pixel bounds, extracts non-PII EXIF presence flags, and computes 64-bit dHash.
- `app/services/quality_analyzer.py`: Laplacian variance blur detection, brightness histogram, compression artifact check, and nighttime luminaire highlight detection (`DARK_NIGHT` vs `PITCH_BLACK`) so valid dark street streetlight photos are preserved.
- `app/detectors/onnx_detector.py`: Verifies `.onnx` SHA-256 checksums against `models/MODEL_MANIFEST.json` at startup, then runs CPU-only (`CPUExecutionProvider`) ONNX Runtime inference.
- `app/services/fault_assessor.py`: Separates `reported_category` from honest `predicted_class` (`OUTAGE`, `DAY_BURNING`, `UNRELATED_IMAGE`, `INSUFFICIENT_EVIDENCE`, `UNSUPPORTED_CLASS`, `UNKNOWN`) and records explicit `uncertainty_reasons` and electrical hazard safety warnings.

### Pretrained Models & Licenses (`apps/ai-service/models/MODEL_MANIFEST.json`)

| Model Key | Architecture & Task | File Size | SHA-256 Checksum | Software / Weight / Data Licenses | Supported vs Unsupported Classes |
|---|---|---|---|---|---|
| `mobilenet_v3_small_imagenet` | `MobileNetV3-Small` (`SCENE_CONTEXT_CLASSIFICATION`) | `10,181,054` bytes | `f0286da6e086f7a77fe4f7cd0307d4f794bdcbef9fcca2da23e7e5b701aba664` | TorchVision weights & export code: **BSD-3-Clause**; ImageNet-1K research labels (`imagenet_labels.json`) | **Supported:** 1000 ImageNet scene classes (`spotlight`, `street_sign`, `pole`, `traffic_light`, unrelated objects). **Unsupported:** `streetlight_fault_outage_proof`, `streetlight_fault_flickering`, `energized_wiring_detection`, `belagavi_custom_pole_damage`. |
| `ssdlite320_mobilenet_v3_large_coco` | `SSDLite320-MobileNetV3-Large` (`OBJECT_DETECTION_COCO`) | `14,139,266` bytes | `b81a3ee2351326d4a46b47ab1c361d332fbf064e57290902a14ab7adfb7638ca` | TorchVision weights & export code: **BSD-3-Clause**; COCO 91-class annotations/labels (`coco_labels.json`): **CC-BY-4.0** | **Supported:** `traffic light`, `person`, `car`, `truck`, `motorcycle`, `bicycle`, `bus`. **Unsupported:** `streetlight_pole`, `damaged_pole`, `fallen_pole`, `missing_fixture`, `exposed_wiring`. |

- **Git Exclusion Policy (`.gitignore`):** Large `.onnx`/`.pt` binaries, `.venv/`, `.env`, `.tools/`, raw datasets, and private evidence files (`storage/private/*`) are excluded from Git tracking.

---

## 3. Reproducible Model Preparation (Fresh Clone Instructions)

1. Install pinned runtime dependencies (CPU inference only):
   ```powershell
   cd apps\ai-service
   python -m venv .venv
   .venv\Scripts\pip.exe install -r requirements.txt
   ```
2. Install pinned training/export dependencies and reproduce both ONNX models + `MODEL_MANIFEST.json`:
   ```powershell
   .venv\Scripts\pip.exe install -r requirements-train.txt
   .venv\Scripts\python.exe scripts\prepare_models.py
   ```
3. Startup loads `CPUExecutionProvider` and validates each `.onnx` file against its `sha256` in `models/MODEL_MANIFEST.json` cleanly before setting `models_loaded = true`.

---

## 4. Calibration Evaluation & Known Limitations (`CALIBRATION_EVALUATION.json`)

- **Evaluation Scope:** `CONTROLLED_CALIBRATION_FIXTURES (NOT FIELD BELAGAVI DATASET)` (`17` controlled synthetic fixtures).
- **Held-out Belagavi Field Accuracy:** `NOT_EVALUATED (awaiting labeled field photographs)`.
- **Confusion Matrix & Excluded Fixtures (`17` total vs `14` in confusion matrix):**
  - **Included (`14` binary quality-suitability fixtures):** `8` positive suitable fixtures (`4` `daytime_suitable` + `4` `nighttime_suitable`, `tp = 8`, `fn = 0`) and `6` negative unsuitable fixtures (`3` `pitch_black_unsuitable` + `3` `blurry_unsuitable`, `tn = 6`, `fp = 0`) -> **Suitability Precision `1.0`, Recall `1.0`, F1 `1.0`**.
  - **Excluded (`3` `document_overexposed_or_unrelated` fixtures, `expected_suitable = None`):** Synthetic sharp document/text scenes pass pixel sharpness/exposure thresholds (`suitable_true = 3`) by design; semantic relevance vs unrelated screenshots is evaluated downstream by `MobileNetV3-Small` + `SSDLite320`, keeping image quality metrics strictly separate from semantic classification.
- **Measured CPU Performance (8-core host, ONNX Runtime CPU):**
  - Latency: `mean = 420.0 ms`, `p95 = 566.71 ms`, `max = 586.63 ms`
  - Process Memory RSS: `183.94 MB`
- **Known Limitations & Future Work:**
  - General-purpose COCO/ImageNet models cannot natively label custom Belagavi streetlight fault categories (`damaged_pole`, `fallen_pole`, `missing_fixture`, `exposed_wiring`); such requests intentionally output `UNSUPPORTED_CLASS` or `UNKNOWN` and escalate to human inspection.
  - Custom streetlight fault model training (`training/train_classifier.py`) and independent held-out Belagavi field accuracy evaluation remain **future work** pending field dataset labeling.

---

## 5. Security Controls

- **Localhost & Internal Authentication:** `apps/ai-service` binds to `127.0.0.1:8001` by default and validates `X-AI-Service-Token` (`AI_SERVICE_SHARED_SECRET`, left unset/uncommitted in `.env.example` and `.gitignore`).
- **Payload & Memory Safety:** Upload size limit (`10 MB`), dimension bound (`8192px`), Pillow `MAX_IMAGE_PIXELS` decompression-bomb guard (`24,000,000` px), magic-number & PIL format allowlist (`JPEG`, `PNG`, `WEBP`), and structured HTTP `400`/`413` responses on corrupted or oversized payloads.
- **Boundary Isolation:** `apps/ai-service` reads strictly from multipart upload bytes in RAM (no arbitrary local file paths or remote URL fetching); Express (`AI_EXTERNAL_PROCESSING_ENABLED=false`) keeps images local, serves `storage/private/` exclusively through authenticated endpoints, restricts `/admin/ai/*` routes to `ADMIN` + CSRF validation, enforces `AbortSignal.timeout` + bounded `ai_jobs` retries, and redacts secrets from logs.

---

## 6. Database Migration 012 & Backup Verification

- **Migration `012_phase6_real_ai_integration.sql`:**
  - Verified cleanly on a **fresh isolated database** (`001`–`012`) and on an isolated **restored Phase 5 database** (`streetlight_care_phase5_complete_20261204_235915.dump`): pre- and post-migration row counts remained identical (`users=30`, `streetlights=19`, `reports=6`, `evidence_uploads=6`, `ai_analysis=6`, `work_orders=2`, `notifications=10`), and all `6` historical mock rows were labeled `is_mock_baseline = TRUE`.
  - Adds `provider_name`, `model_name`, `model_version`, `analysis_status`, `assessment_outcome`, `quality_metrics`, `detected_objects`, `predicted_class`, `uncertainty_reasons`, `recommended_action`, `processing_duration_ms`, `error_info`, `feedback_category`, `corrected_fault_category`, `is_mock_baseline` to `ai_analysis`, and creates `ai_feedback_history` and `ai_model_registry`.
- **Phase 6 Backups (`.tools/backups/phase6_final/`, excluded from Git via `.gitignore`):**
  - Database custom dump: `streetlight_care_phase6_complete_20261208_230324.dump` (`84,006` bytes, SHA-256 `D6384C1C588574C6CBEFF7AC09050576DD3E907E6A3A393A83D58A5DED85835B`)
  - Private evidence zip archive: `private_evidence_phase6_20261208_230324.zip` (`429,769` bytes, SHA-256 `B6FCF4BB9BFA6EB066055B62FBF86322C987BBA775D788BBA2FB33B4586C9960`)
  - Isolated restore verification confirmed exact table/record parity (`30` users, `19` streetlights, `6` reports, `6` evidence, `6` AI rows, `2` work orders, `10` notifications, `3` Phase 6 AI tables) and `1,964 / 1,964` restored private files while leaving the main `streetlight_care` database untouched.

---

## 7. Final Verification Summary (`179 / 179` Passed)

All automated checks executed cleanly against the final source on isolated test databases (`streetlight_care_test`, `streetlight_care_browser_test`):

- **Shared Package (`npm --prefix packages/shared test`):** `8 / 8` passed.
- **Python AI Microservice (`pytest apps/ai-service/tests -v`):** `4 / 4` passed (`1` upstream Starlette `httpx` deprecation warning).
- **Backend Integration & Security (`scripts/run_all_backend_tests.ps1`, 11 suites):** `107 / 107` passed (`app` 3, `auth` 14, `evidence` 17, `reports` 23, `admin` 9, `ai` 22, `streetlights` 5, `residentPortal` 4, `maintenanceSecurity` 4, `technicianPortal` 4, `realAiIntegration` 2).
- **Playwright Browser Verification (`scripts/run_all_browser_suites.ps1`, 7 suites with live local ONNX on `8001`):** `60 / 60` passed (Map 12, Resident Portal 8, Registration Fix 7, Phase 4 Admin 10, Full E2E 5, Phase 5 Technician & Inventory 10, Phase 6 Real Local ONNX AI 8).
- **Production Builds:** `packages/shared` (`tsc`), `apps/api` (`tsc`), and `apps/web` (`tsc && vite build`, `1,643` modules) all exited `0`.
