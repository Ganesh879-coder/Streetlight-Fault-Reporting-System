# Streetlight Care — API Specification

## 1. Protocol & Conventions
- **Base URL**: `/api/v1`
- **Data Format**: `application/json` (except image uploads: `multipart/form-data`)
- **Authentication**: Bearer Token in `Authorization` header (`Bearer <JWT>`)

### Standard Response Envelope
All responses adhere to the standard envelope:
```json
{
  "success": true,
  "data": { ... },
  "message": "Optional user-friendly message",
  "meta": { ... }
}
```

### Standard Error Envelope
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input parameters",
    "details": [ ... ]
  }
}
```

---

## 2. Core Endpoints

### System & Health
- `GET /api/v1/health`: Server health check, uptime, and database connectivity.

### Authentication & Sessions (`/api/v1/auth`)
- `POST /api/v1/auth/register`: Register new resident account with email, password, full name, and optional phone. Sets `authToken` HTTP-only cookie.
- `POST /api/v1/auth/login`: Authenticate resident or administrator with email & password. Rate-limited to 5 attempts per 15 minutes. Sets `authToken` HTTP-only cookie.
- `POST /api/v1/auth/logout`: Revoke active session in PostgreSQL and clear `authToken` cookie.
- `GET /api/v1/auth/me`: Retrieve currently authenticated user profile and verified database role.

### Admin Verification & Authorization (`/api/v1/admin`)
- `GET /api/v1/admin/ping`: Protected administrative route requiring `ADMIN` role. Validates active session and returns authority confirmation.
- `GET /api/v1/admin/stats`: Aggregate counts (total, pending, verified, resolved, duplicate risk). [Phase 4]
- `GET /api/v1/admin/reports`: Filter and search reports across Macche, Belagavi. [Phase 4]
- `PATCH /api/v1/admin/reports/:id/status`: Transition report status, add remarks, append to history. [Phase 4]
- `POST /api/v1/admin/reports/:id/resolution`: Mark resolved with optional repair image proof. [Phase 4]

### Evidence Capture & Staging (`/api/v1/evidence`) — Phase 2
- `POST /api/v1/evidence`:
  - **Auth**: Required (`RESIDENT` or `ADMIN`) + CSRF validation
  - **Content-Type**: `multipart/form-data`
  - **Fields**:
    - `image` (binary file, max 10 MB, JPEG/PNG/WebP, validated via magic bytes)
    - `latitude` (float, -90 to 90)
    - `longitude` (float, -180 to 180)
    - `gpsAccuracyMeters` (float, optional)
    - `clientCapturedAt` (ISO 8601 string, optional)
  - **Behavior**:
    - Generates server-side UUID storage path in `storage/private/`
    - Calculates SHA-256 cryptographic digest of received bytes
    - Evaluates Macche study-area geofence (warns if outside, does not reject)
    - Sets 24-hour staging expiry timestamp
    - Restricts ownership strictly to authenticated user session
  - **Response**: 201 Created with `EvidenceUpload` object.
- `GET /api/v1/evidence/:id`:
  - **Auth**: Required (Owner or `ADMIN`)
  - **Response**: 200 OK with evidence metadata (UUID, digest, GPS, study area flag, dimensions). Returns 403 Forbidden for other residents.
- `GET /api/v1/evidence/:id/image`:
  - **Auth**: Required (Owner or `ADMIN`)
  - **Response**: 200 OK with streamed binary image (`Content-Type: image/jpeg` etc.). Protected by session cookie/token; 401 for unauthenticated, 403 for unauthorized users. Never exposed as public static files.

### Fault Reporting & Resident Tracking (`/api/v1/reports`) — Phase 3
- `POST /api/v1/reports`:
  - **Auth**: Required (`RESIDENT` or `ADMIN`)
  - **Request Body (JSON)**:
    - `evidenceId` (UUID string, required): Staged evidence reference
    - `category` (Enum, required): `OUTAGE`, `FLICKERING`, `BROKEN_FIXTURE`, `DAY_BURNING`, `EXPOSED_WIRING`, `POLE_DAMAGE`, `OTHER`
    - `description` (String, min 5, max 1000, required)
    - `addressText` (String, optional, max 255)
    - `poleNumber` (String, optional, max 50)
  - **Transaction Workflow**:
    1. Locks staged evidence record (`SELECT ... FOR UPDATE`).
    2. Validates ownership, active state (`status = 'STAGED'`), and non-expiry (`expires_at > NOW()`).
    3. Atomically generates human-readable sequential report code (`SLC-YYYY-XXXXXX`) via PostgreSQL sequence `report_code_seq`.
    4. Copies telemetry into `images` ledger.
    5. Updates evidence status to `'ATTACHED'`.
    6. Inserts report with initial status `SUBMITTED`.
    7. Atomically creates initial immutable entry in `status_history`.
  - **Response**: 201 Created with safe `Report` details and unique `reportCode`.
  - **Error Codes**: 400 Bad Request (expired/invalid evidence), 403 Forbidden (cross-user evidence tampering), 409 Conflict (evidence already attached).

- `GET /api/v1/reports/my`:
  - **Auth**: Required (`RESIDENT` or `ADMIN`)
  - **Query Parameters**: `page` (default 1), `limit` (default 20, max 100), `status` (optional filter)
  - **Response**: 200 OK with paginated array of reports owned by the authenticated user and pagination metadata.

- `GET /api/v1/reports/:id`:
  - **Auth**: Required (Author Resident or `ADMIN`)
  - **Response**: 200 OK with complete report details including authenticated evidence image stream URL, GPS coordinates, accuracy, and full chronological `statusHistory` array. Returns 403 Forbidden if accessed by an unauthorized resident.

### Administrative Operations & Analytics (`/api/v1/admin`) — Phase 4
- `GET /api/v1/admin/stats`:
  - **Auth**: Required (`ADMIN` role only)
  - **Response**: 200 OK with aggregated KPI metrics:
    - `totalReports`: Total number of submissions.
    - `statusCounts`: Record of report count by status.
    - `categoryCounts`: Record of report count by defect category.
    - `pendingTriageCount`: Submissions requiring admin or civic review (`SUBMITTED`, `AI_REVIEW`, `PENDING_VERIFICATION`).
    - `activeRepairsCount`: Dispatched maintenance items (`VERIFIED`, `IN_PROGRESS`).
    - `resolvedCount`: Completed repairs (`RESOLVED`).
    - `criticalHazardsCount`: Unresolved electrical hazards (`EXPOSED_WIRING`, `POLE_DAMAGE`).
    - `avgResolutionTimeHours`: Average time to resolve in hours.
    - `weeklyActivity`: 7-day trend array of `{ date, submitted, resolved }`.

- `GET /api/v1/admin/reports`:
  - **Auth**: Required (`ADMIN` role only)
  - **Query Parameters**:
    - `page` (number, default: 1)
    - `limit` (number, default: 20)
    - `search` (string, optional): Full-text keyword match across report code, description, address text, resident name, and category.
    - `status` (ReportStatus | ReportStatus[], optional)
    - `category` (FaultCategory | FaultCategory[], optional)
    - `sortBy` ('createdAt' | 'updatedAt' | 'reportCode' | 'category' | 'status', default: 'createdAt')
    - `sortOrder` ('ASC' | 'DESC', default: 'DESC')
    - `allForMap` (boolean, optional): Fetches up to 500 reports without pagination for rendering spatial pins on the Macche ward map.
  - **Response**: 200 OK with `{ reports, total, page, limit, totalPages }`.

- `PATCH /api/v1/admin/reports/:id/status`:
  - **Auth**: Required (`ADMIN` role only, CSRF-protected)
  - **Request Body (JSON)**:
    - `newStatus` (ReportStatus enum, required): Valid target status per state machine.
    - `remarks` (String, min 3, max 500, required): Administrative dispatch or triage note.
  - **Behavior**:
    - Validates state transition against `ALLOWED_STATUS_TRANSITIONS`.
    - Updates `reports.status` and `reports.resolved_at` (if transitioning to `RESOLVED`).
    - Appends an immutable record into `status_history` recording actor ID, name, old status, new status, and remarks.
    - Emits structured record in `audit_logs`.
  - **Response**: 200 OK with updated report object.

- `POST /api/v1/admin/reports/:id/resolution`:
  - **Auth**: Required (`ADMIN` role only, CSRF-protected)
  - **Request Body (JSON)**:
    - `remarks` (String, min 3, max 1000, required): Municipal repair notes describing work completed by maintenance crews.
    - `repairEvidenceId` (UUID, optional): Staged photo evidence of the repaired luminaire/fixture.
  - **Behavior**:
    - Verifies report exists and status transition to `RESOLVED` is permitted.
    - If `repairEvidenceId` is provided: attaches staged image to report with `image_type = 'REPAIR_EVIDENCE'` in `images` ledger, records SHA-256 hash, and marks evidence as `ATTACHED`.
    - Sets `status = 'RESOLVED'`, `resolved_at = NOW()`, `resolved_by = admin_id`, and `resolution_notes = remarks`.
    - Appends immutable `status_history` record and emits `audit_logs` entry.
  - **Response**: 200 OK with resolved report object including both initial defect photo and repair verification photo metadata.

---

### AI-Assisted Analysis & Authenticity Telemetry — Phase 5

- `GET /api/v1/reports/:id/ai-analysis`:
  - **Auth**: Required (Report Owner or `ADMIN`)
  - **Behavior**: Retrieves advisory AI findings for the specified report. For citizen residents, returns plain-language advisory explanations, physical presence indicators, and the functional electrical verification limitation notice. Never leaks API keys, provider credentials, or unredacted system exceptions.
  - **Response**: 200 OK with `{ analysis: AiAnalysis, job: AiJobRecord }`.

- `GET /api/v1/admin/reports/:id/ai-analysis`:
  - **Auth**: Required (`ADMIN` role only)
  - **Behavior**: Returns full multi-stage AI telemetry for municipal administrators, including:
    - Visual findings (streetlight presence, visible defects, severity suggestion, factual observations, limitations, provider/model).
    - Duplicate detection (exact SHA-256 match, candidate report IDs/codes, 64-bit dHash Hamming distances, similarity %, spatial distance).
    - Authenticity indicators (dedicated synthetic detector score, composite heuristic risk index, 6 independent signals breakdown).
    - Human administrative review state and reviewer audit details.
  - **Response**: 200 OK with `{ analysis: AiAnalysis, job: AiJobRecord }`.

- `POST /api/v1/admin/reports/:id/ai-analysis/retry`:
  - **Auth**: Required (`ADMIN` role only, CSRF-protected)
  - **Request Body (JSON)**:
    - `force` (boolean, optional): Bypass retry counter if administrator explicitly overrides.
    - `reason` (string, max 500, optional): Administrative rationale for re-running analysis.
  - **Behavior**: Resets `ai_jobs` status to `'PENDING'`, resets attempt counters, and clears previous safe error states so workers can reprocess the private image.
  - **Response**: 200 OK with re-queued `job` record.

- `POST /api/v1/admin/reports/:id/ai-analysis/review`:
  - **Auth**: Required (`ADMIN` role only, CSRF-protected)
  - **Request Body (JSON)**:
    - `reviewState` (Enum, required): `'CONFIRMED'` | `'INCONCLUSIVE'` | `'FURTHER_INSPECTION_REQUIRED'` | `'REJECTED'`
    - `remarks` (String, min 3, max 1000, required): Administrative review justification.
  - **Behavior**: Records the authoritative human decision in `ai_analysis` with `reviewed_by = admin_id`, `reviewed_at = NOW()`, and `review_remarks`. Preserves the report's administrative lifecycle status independently from the AI review determination.
  - **Response**: 200 OK with updated `analysis` record.



