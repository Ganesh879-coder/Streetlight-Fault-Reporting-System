# Streetlight Care — AI Dataset, Model Validation & Evaluation Strategy

## 1. Executive Summary & Scientific Disclaimer

The **Streetlight Care** system uses a modular, hybrid architecture combining:
1. **Commercial off-the-shelf multimodal vision foundation models** (e.g. OpenAI GPT-4o-mini, Google Gemini 1.5 Flash Vision, or deterministic local test mock) for surface-level physical defect observation and streetlight fixture presence.
2. **Dedicated synthetic/AI-generated image detector APIs** (e.g. Sightengine `genai` API) providing provisional synthetic classification scores.
3. **Deterministic server-computed hashes & geospatial algorithms** (SHA-256 binary hash, 64-bit dHash perceptual distance, spatial Haversine bounding boxes, and geofence polygon checks).
4. **Heuristic multi-factor authenticity scoring** combining 6 orthogonal indicators without claiming mathematical or forensic proof of photographic authenticity.

> [!CAUTION]
> **Prominent Model Limitation Notice:**
> The off-the-shelf multimodal vision foundation models used in Phase 5 **were not custom-trained on municipal electrical infrastructure or Belagavi utility poles**. They can recognize prominent physical anomalies (e.g., fractured lamp housings, leaning poles, severely dangling cables), but **they cannot determine internal electrical faults, day-burning timers, blown fuses, or intermittent voltage drops from a single still photograph**. The human municipal administrator is the final verification authority.

---

## 2. Inferences: Learned Predictions vs. Deterministic Checks

To maintain transparency and explainability, every signal and finding produced by the system is explicitly categorized as either a **learned statistical prediction** or a **deterministic cryptographic/mathematical calculation**:

| Pipeline Component | Mechanism | Category | Explainability & Limitations |
| :--- | :--- | :--- | :--- |
| **Streetlight Presence** | Multimodal Vision Prompt | **Learned Prediction** | Inferred from image context. May be uncertain under severe fog, rain, or night shadows. |
| **Visible Defect Categories** | Multimodal Vision Prompt | **Learned Prediction** | Limited to visual physical surface damage. Cannot detect internal circuit faults. |
| **Visual Severity Score** | Multimodal Vision Prompt | **Learned Prediction** | Advisory heuristic based on visible obstruction or physical danger. |
| **Outage / Flickering Verification** | Rule-based Limiter | **Deterministic Rule** | Flags `NOT_VISUALLY_VERIFIABLE` for non-physical electrical defects. |
| **Exact Duplicate Check** | SHA-256 Digest | **Deterministic Math** | 100% exact cryptographic byte match against previously uploaded evidence. |
| **Perceptual Similarity** | 64-bit dHash + Hamming | **Deterministic Math** | Measures grayscale luminance gradient difference. Resistant to minor JPEG compression. |
| **Geographic Candidate Filter** | Haversine Formula | **Deterministic Math** | Filters candidate comparisons to within configurable radius (default 250m). |
| **Macche Geofence Check** | Geographic Distance | **Deterministic Math** | Computes radial distance from Macche municipal center (15.8202° N, 74.4754° E). |
| **Capture Temporal Coherence** | Timestamp Delta | **Deterministic Math** | Compares client-reported EXIF/capture time against server arrival timestamp. |
| **AI-Generated Image Score** | Dedicated API (Sightengine) | **Learned Prediction** | Proprietary statistical classifier. Output treated as provisional risk score. |
| **Composite Authenticity Risk** | Weighted Aggregation | **Deterministic Heuristic** | Weighted index normalized to [0.0, 1.0]. Never claimed as mathematical proof of fraud. |

---

## 3. Dataset Collection & Annotation Protocol (Future Custom Model Roadmap)

Although Phase 5 utilizes off-the-shelf vision foundation models, a dedicated domain-specific model (such as a fine-tuned YOLOv8 or Vision Transformer) may be evaluated in future phases. The following data collection and annotation protocol must be strictly observed.

### 3.1 Resident Consent & Privacy Safeguards
1. **Explicit Consent**: Citizen contributors must provide affirmative consent during capture that photos will be stored privately for municipal maintenance and public-interest machine learning evaluation.
2. **Personally Identifiable Information (PII) Redaction**: Automated pre-processing must blur vehicle license plates, house numbers, and human faces prior to training set inclusion.
3. **License & Open Governance**: Municipal dataset release must adhere to open civic data standards while protecting individual resident locations.

### 3.2 Target Classes & Annotation Taxonomy
For future bounding-box and segmentation annotations:
- `CLASS_01_FIXTURE_INTACT`: Streetlight luminaire housing fully intact and functional.
- `CLASS_02_FIXTURE_BROKEN`: Cracks, missing lens, detached housing, or dangling luminaire.
- `CLASS_03_POLE_INTACT`: Vertical structural pole with no structural bend or corrosion.
- `CLASS_04_POLE_DAMAGED`: Visibly leaning (>15° from vertical), buckled, or cracked concrete/steel base.
- `CLASS_05_EXPOSED_WIRING`: Dangling power cables, open junction box at pole base, or exposed live splices.
- `CLASS_06_SOLAR_PANEL_DAMAGED`: Broken PV glass or stolen photovoltaic panel on solar streetlights.
- `CLASS_07_NON_STREETLIGHT`: Background clutter (trees, utility poles without lights, buildings).

### 3.3 Dataset Partitioning Strategy
To prevent data leakage across geographic clusters:
- **Spatial Stratification**: Partitioning into Train (70%), Validation (15%), and Test (15%) must be split by geographic sectors or wards in Macche rather than purely random row-level splitting. This ensures the model is evaluated on streets and pole designs it has never seen during training.
- **Diurnal Balance**: Minimum 40% daytime captures, 40% nighttime/dusk captures, and 20% adverse weather (rain, high humidity lens fogging).

---

## 4. Quantitative Evaluation Metrics & Error Analysis

When validating candidate vision models, the following statistical metrics must be tracked:

### 4.1 Classification & Detection Metrics
$$\text{Precision} = \frac{TP}{TP + FP}, \quad \text{Recall} = \frac{TP}{TP + FN}, \quad F_1 = 2 \times \frac{\text{Precision} \times \text{Recall}}{\text{Precision} + \text{Recall}}$$

- **Intersection-over-Union (IoU)**: $\text{IoU} \ge 0.50$ threshold for bounding-box streetlight detection.
- **Mean Average Precision (mAP@0.50:0.95)**: Computed across all fault classes.
- **Confusion Matrix**: Full breakdown of actual vs. predicted categories to detect systemic biases (e.g., trees misclassified as exposed wiring).

### 4.2 False-Positive vs. False-Negative Risk Trade-offs
In civic infrastructure:
- **False-Negative Hazard (Class: Exposed Wiring / Damaged Pole)**: High public-safety risk. A live dangling cable marked "No Defect" leaves residents exposed to electrical hazards. Recall must be prioritized ($\ge 95\%$) on hazard categories.
- **False-Positive Outage (Class: Outage)**: Low safety risk, but wastes technician travel time. Still photos must default to `NOT_VISUALLY_VERIFIABLE` rather than falsely claiming verified circuit outage.

---

## 5. Synthetic Image Detection: Failure Modes & Limitations

Dedicated synthetic/AI-generated image detectors (including Sightengine and commercial equivalents) exhibit documented failure modes:
1. **Resizing and Downsampling**: Bilinear downsampling removes high-frequency frequency-domain artifacts (e.g. Fourier grid artifacts) left by diffusion model upscalers.
2. **Aggressive JPEG Re-compression**: In-browser Canvas conversion and WebP compression can erase diffusion noise fingerprints, leading to false negatives (synthetic images passing as authentic).
3. **Sensor Noise Misinterpretation**: Genuine photos taken on low-cost smartphone cameras in extreme low-light conditions (ISO > 3200) contain heavy sensor chroma noise and lens blur that detectors occasionally mistake for diffusion artifacts.
4. **EXIF Stripping**: Modern browsers, chat apps (WhatsApp, Telegram), and web canvases strip EXIF tags. The absence of camera metadata is **never** treated as proof of forgery.

---

## 6. Audit Trail & Human Oversight Guarantee

Under VTU Community Project guidelines and ethical municipal governance:
1. AI outputs are advisory telemetry displayed alongside evidence photographs.
2. The AI pipeline cannot automatically resolve, cancel, or reject citizen reports.
3. Every human review is recorded in `ai_analysis` with `reviewed_by`, `reviewed_at`, and `review_remarks`.
4. Any rejected or inconclusive AI assessment leaves the report fully eligible for manual technician dispatch.
