# Streetlight Care — Architecture Specification

## 1. System Overview
**Streetlight Care** is an AI-assisted streetlight fault reporting and monitoring platform specifically engineered for the community of **Macche, Belagavi** (VTU Community Project for CSE).

The platform bridges citizen reports and civic administrative action through a secure, mobile-friendly PWA and an administrative management dashboard backed by an AI-assisted verification pipeline.

```
+---------------------------------------------------------------------------------------+
|                                    USERS & CLIENTS                                    |
+-------------------------------------------+-------------------------------------------+
|             Resident Citizen              |           Municipal Administrator         |
|   (Mobile-First PWA, GPS, Live Camera)    |         (Desktop Dashboard & Map)         |
+-------------------------------------------+-------------------------------------------+
                                     │                               │
                                     ▼                               ▼
                      +---------------------------------------------+
                      |         apps/web (React 18 + Vite)          |
                      |   - React Router, Leaflet, PWA Service      |
                      |   - Shared design tokens, Vanilla CSS       |
                      +---------------------------------------------+
                                             │  HTTPS / REST / JSON
                                             ▼
                      +---------------------------------------------+
                      |          apps/api (Node.js + Express)       |
                      |   - TypeScript, Helmet, Rate Limiter        |
                      |   - Zod Validation Middleware               |
                      |   - JWT Authentication & RBAC Guard         |
                      |   - Image Magic-Number & SHA-256 Validator  |
                      +---------------------------------------------+
                            │                 │                 │
                            ▼                 ▼                 ▼
          +-------------------+     +------------------+     +-------------------+
          | PostgreSQL DB     |     | Private Storage  |     | AI Pipeline       |
          | - reports         |     | - storage/private|     | - Detection & Cat |
          | - users           |     | - Authenticated  |     | - Duplicate Hash  |
          | - images          |     |   stream only    |     | - Authenticity    |
          | - ai_analysis     |     +------------------+     |   Risk Engine     |
          | - status_history  |                              +-------------------+
          | - audit_logs      |
          +-------------------+
```

---

## 2. Monorepo Structure

- **`apps/web`**:
  - Progressive Web Application (PWA) built with React 18, Vite, TypeScript, and React Router.
  - Interactive Leaflet maps with custom marker pinpoints for Macche, Belagavi.
  - Device camera access utilizing HTML5 `MediaDevices.getUserMedia` with fallback file capture.
  - Responsive, modern mobile-first UI with dark/light themes and accessible micro-interactions.

- **`apps/api`**:
  - Express server in TypeScript with strict typing.
  - Layered architecture: Controllers -> Services -> Repositories/Database -> Models.
  - Robust error handling, centralized logging, and rate limiting.
  - Streaming endpoints for secure, authenticated image retrieval.

- **`packages/shared`**:
  - Shared domain models, TypeScript interfaces, Zod schemas, status enums, and API response envelopes.
  - Single source of truth for both frontend and backend.

- **`storage/private`**:
  - Secure filesystem location hosting uploaded imagery.
  - Protected from direct public HTTP access. Served only after authorization and validation.

---

## 3. Report Lifecycle State Machine

A report progresses through a rigorous administrative and automated lifecycle:

```
[SUBMITTED]
    │
    ▼
[AI_REVIEW] ──(AI classifies fault, computes duplicate/authenticity risk)──┐
    │                                                                      │
    ▼                                                                      ▼
[PENDING_VERIFICATION] ◄───────────────────────────────────────────────────┘
    │
    ├─────────────► [NEEDS_MORE_INFORMATION] ──► (Citizen updates) ──┐
    │                                                                │
    ├─────────────► [DUPLICATE]                                      │
    │                                                                │
    ├─────────────► [REJECTED]                                       │
    │                                                                │
    ▼                                                                ▼
[VERIFIED] ◄─────────────────────────────────────────────────────────┘
    │
    ▼
[IN_PROGRESS] (Dispatched to field maintenance crew)
    │
    ▼
[RESOLVED] (Repair complete; before/after evidence documented)
```

Every transition generates an immutable record in `status_history`.

---

## 4. Phase 3 Transactional Evidence Linking Architecture

In Phase 3, the bridge connecting staged client evidence to verified civic reports is implemented with the following invariants:
1. **Row-Level Transaction Locking**:
   - `SELECT ... FOR UPDATE` locks the evidence record in `evidence_uploads`.
   - Checks that `status = 'STAGED'`, `user_id` matches the authenticated session, and `expires_at > NOW()`.
2. **Atomic Report Code Generation**:
   - Uses PostgreSQL sequence `report_code_seq` via `SELECT nextval('report_code_seq')` to format formatted codes `SLC-YYYY-XXXXXX`.
   - Guarantees zero sequence collision under concurrent multi-user submissions.
3. **Database Invariants**:
   - Unique partial index `idx_reports_evidence_id_unique` guarantees single-use evidence attachment.
   - Status updates in `status_history` are committed within the same database transaction as the report record.
4. **Ownership Barriers**:
   - Residents are strictly isolated: `GET /api/v1/reports/:id` returns 403 Forbidden if a resident attempts to access another resident's report.
   - Administrators possess authorized role privilege to inspect all reports across Macche and execute permitted status transitions.

---

## 5. Phase 5 Hybrid AI Pipeline Architecture

The AI subsystem operates as a loosely-coupled, asynchronous analysis pipeline designed with strict security, fault isolation, and explainability:

```
[Citizen Report Submission]
             │
             ├──► Returns HTTP 201 Created immediately
             │
             ▼
   [ai_jobs Table Enqueue] (Status: PENDING)
             │
             ▼
[PostgreSQL Job Claiming: FOR UPDATE SKIP LOCKED]
             │
             ├─► Vision Analysis: OpenAI GPT-4o-mini / Gemini 1.5 Flash / Mock Provider
             ├─► Duplicate Detection: SHA-256 exact match + 64-bit dHash (Hamming <= 10)
             ├─► Synthetic Detector: Sightengine genai API / Mock Authenticity Provider
             └─► Multi-Signal Heuristic: 6-signal composite risk score calculation
             │
             ▼
 [ai_analysis Table Persistence] (Stores visual, duplicate, & authenticity findings)
             │
             ▼
 [Administrative Human Review] (Admin records authoritative confirmation or flags inspection)
```

### Key Architectural Invariants:
1. **Advisory Separation**: AI analysis never directly changes administrative report status or resolves/rejects reports. It informs municipal decisions via structured advisory telemetry.
2. **Durable Job Processing**: Background jobs survive server restarts, support exponential backoff retries, and recover expired locks without duplicate processing.
3. **Pure-TypeScript In-Memory Hashing**: The 64-bit difference hash (dHash) is computed using pure JS image parsers (`pngjs`, `jpeg-js`) without requiring native C++ binary dependencies (such as libvips or ImageMagick), ensuring seamless portability across Windows and Linux.
4. **Zero-Trust Private Vault Retrieval**: Evidence reading reuses the verified private evidence service and never mounts `storage/private/` publicly.


