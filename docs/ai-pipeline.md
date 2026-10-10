# Streetlight Care — Phase 5: Hybrid AI Pipeline Specification

## 1. Overview & Core Philosophy

The AI pipeline in **Streetlight Care** is designed as an explainable, secure, and privacy-preserving decision-support assistant for municipal administrators and engineers managing civic streetlights in Macche, Belagavi.

> [!IMPORTANT]
> **Core Architecture Principles**:
> 1. **Advisory Decision Support**: AI findings are advisory signals, **never an infallible verdict**. An automated system cannot definitively prove whether an image is physical reality or synthetic. The human municipal administrator is the final verification authority.
> 2. **Physical Still-Photo Limitation**: A single still photograph cannot prove that an electric circuit switches on or that a lamp flickers intermittently. For such cases, the system reports `NOT_VISUALLY_VERIFIABLE` with a clear explanation that electrical verification requires a nighttime inspection or field electrical testing.
> 3. **Non-Blocking Durable Asynchronous Processing**: Report submissions return immediately to residents (`HTTP 201 Created`). Background AI processing is persisted in the PostgreSQL `ai_jobs` table and processed asynchronously via durable claiming (`FOR UPDATE SKIP LOCKED`) without blocking web traffic.
> 4. **Zero-Trust Private Evidence Protection**: Evidence images are stored in `storage/private/` and are never publicly mounted. Images are only transmitted to third-party AI APIs when `AI_EXTERNAL_PROCESSING_ENABLED=true` and valid credentials are affirmatively configured.

---

## 2. Multi-Stage Modular Architecture

```
[Citizen Photographic Evidence Upload (storage/private/)]
                           │
           ┌───────────────┴───────────────┐
           ▼                               ▼
 [1. SHA-256 Exact Hash]         [2. 64-bit dHash Perceptual Hash]
           │                               │
           └───────────────┬───────────────┘
                           │
                           ▼
          [Spatial Radius Candidate Query (<= 250m)]
                           │
     ┌─────────────────────┼─────────────────────┐
     ▼                     ▼                     ▼
[3. Vision Provider]  [4. Authenticity]     [5. Heuristic Signals]
  - OpenAI GPT-4o-mini   - Sightengine GenAI   - Geofence distance
  - Gemini 1.5 Flash     - Provisional risks   - Temporal coherency
  - Deterministic Mock   - Synthetic score     - Resolution/bytes
     │                     │                     │
     └─────────────────────┼─────────────────────┘
                           │
                           ▼
          [6. Composite Authenticity Risk Engine]
              (Provisional Heuristic Index [0.0 - 1.0])
                           │
                           ▼
            [7. Durable ai_analysis Persistence]
                           │
        ┌──────────────────┴──────────────────┐
        ▼                                     ▼
 [Resident Plain-Language]           [Admin Full Telemetry]
 Advisory Summary & Notice            4-Area Verification Console
                                      & Immutable Human Review
```

---

## 3. Provider Abstractions & Implementation

All providers implement strict TypeScript interfaces (`packages/shared` and `apps/api/src/services/ai/providers/types.ts`):

### 3.1 Vision-Based Fault Analysis (`IVisionProvider`)
- **Implementations**:
  - `MockVisionProvider`: Deterministic local provider for testing and zero-cost offline development. Returns factual observations and flags `NOT_VISUALLY_VERIFIABLE` for non-physical electrical defects.
  - `OpenAiVisionProvider`: Official OpenAI Chat Completions API with multimodal vision (`gpt-4o-mini`, `gpt-4o`).
  - `GeminiVisionProvider`: Google Gemini 1.5 Flash Vision integration.
- **Output Schema (`VisionFinding`)**:
  - `streetlightPresent`: `YES` | `NO` | `UNCERTAIN`
  - `visibleCategories`: Array of `FaultCategory` (`BROKEN_FIXTURE`, `POLE_DAMAGE`, `EXPOSED_WIRING`, etc.)
  - `observations`: Bulleted factual visual observations.
  - `visualSeverity`: `LOW` | `MEDIUM` | `HIGH` | `UNKNOWN`
  - `suitableForAnalysis`: Boolean indicating photo quality and clarity.
  - `limitations`: Explicit unresolved questions and electrical verification limitations.
  - `provider` & `model`: Versioned model telemetry.
  - `state`: `SUCCESS` | `NOT_CONFIGURED` | `FAILED` | `UNAVAILABLE` | `NOT_SUITABLE`

### 3.2 AI-Generated Synthetic Image Detection (`IAuthenticityProvider`)
- **Implementations**:
  - `MockAuthenticityProvider`: Deterministic baseline model for local verification.
  - `SightengineAuthenticityProvider`: Official Sightengine `genai` API endpoint (`https://api.sightengine.com/1.0/check.json?models=genai`).
- **Provisional Thresholds**:
  - Low Risk: Reported synthetic score $\le 0.30$
  - Medium Risk: $0.30 < \text{Score} \le 0.70$
  - High Risk: $\text{Score} > 0.70$

### 3.3 Exact & Perceptual Duplicate Detection
- **Exact SHA-256 Digest**: Computed server-side on raw uploaded bytes. Instant match against prior reports.
- **Perceptual dHash (Difference Hash)**:
  - Pure TypeScript implementation using `pngjs` and `jpeg-js`.
  - Resizes image to $9 \times 8$ grayscale matrix (72 pixels).
  - Computes 64-bit row-wise luminance gradient hash.
  - Compares with candidate images using Hamming distance ($D_H$).
  - Similarity percentage: $\text{Sim} = \frac{64 - D_H}{64} \times 100\%$.
  - Candidate pre-filtering: Restricts candidate report comparison to previous reports within a configurable spatial radius (default 250 metres) using bounding box indexed queries.

---

## 4. Multi-Signal Heuristic Authenticity Risk Assessment

The authenticity risk index aggregates 6 independent, orthogonal signals into a provisional score:

| Signal Name | Method | Weight | Evaluation Criteria |
| :--- | :--- | :---: | :--- |
| **Dedicated Synthetic Detector** | Sightengine / Mock API | $30\%$ | Reported AI generation probability score. |
| **Exact SHA-256 Re-use** | Binary Hash Query | $25\%$ | Flagged if identical photo bytes were previously submitted. |
| **Perceptual Similarity** | 64-bit dHash Hamming | $15\%$ | Flagged if visual similarity $\ge 90\%$ within spatial radius. |
| **Temporal Coherence** | EXIF / Client Delta | $10\%$ | Delta between capture time and server arrival time. |
| **Geographic Feasibility** | Macche Geofence (15km) | $10\%$ | Flagged as location discrepancy if outside 15km perimeter. |
| **Photographic Integrity** | File bytes & dimensions | $10\%$ | Flagged if unusually small (< 10 KB thumbnail). |

Missing signals (such as stripped EXIF or omitted GPS) are marked `UNAVAILABLE` and do not independently establish fraud.

---

## 5. Durable Background Job Queue (`ai_jobs`)

To prevent worker crashes and race conditions:
1. **Schema**: `ai_jobs` table tracks `id`, `report_id`, `status` (`PENDING`, `PROCESSING`, `COMPLETED`, `PARTIAL`, `FAILED`), `attempt_count`, `max_attempts`, `locked_at`, `locked_by`, `next_retry_at`, and error diagnostics.
2. **PostgreSQL Safe Claiming**:
   ```sql
   UPDATE ai_jobs
   SET status = 'PROCESSING', locked_at = NOW(), locked_by = $1, attempt_count = attempt_count + 1
   WHERE id = (
     SELECT id FROM ai_jobs
     WHERE (status = 'PENDING' OR (status = 'FAILED' AND attempt_count < max_attempts AND next_retry_at <= NOW()))
       AND (locked_at IS NULL OR locked_at < NOW() - INTERVAL '5 minutes')
     ORDER BY created_at ASC
     LIMIT 1
     FOR UPDATE SKIP LOCKED
   ) RETURNING *;
   ```
3. **Standalone Worker**: Can run independently via `npm run worker:ai` or inline via dev server.
4. **Idempotent Analysis**: Reprocessing a report updates the existing `ai_analysis` row rather than duplicating records or creating extraneous status transitions.

---

## 6. Administrative Human Review & State Transition Rules

1. **AI Output is Advisory**: Reports remain in `SUBMITTED` until explicitly reviewed or transitioned by municipal staff.
2. **Review States**: `PENDING`, `CONFIRMED`, `INCONCLUSIVE`, `FURTHER_INSPECTION_REQUIRED`, `REJECTED`.
3. **Audit Trail**: Every administrative review stores `reviewed_by` (UUID of admin), `reviewed_at` (ISO timestamp), and `review_remarks`.
