# Streetlight Care — Database Specification

## 1. Relational Schema Architecture

The database is built on PostgreSQL using UUID primary keys (`gen_random_uuid()`) for entities, strict foreign key constraints, proper indexing on foreign keys and timestamps, and JSONB fields for rich AI telemetry.

```
                    +--------------------+
                    |       users        |
                    +--------------------+
                    | id (UUID, PK)      |
                    | email (VARCHAR, UQ)|
                    | password_hash      |
                    | full_name (VARCHAR)|
                    | phone (VARCHAR)    |
                    | role (user_role)   |
                    | is_active (BOOL)   |
                    | created_at (TZ)    |
                    | updated_at (TZ)    |
                    +---------+----------+
                              | 1
                              |
                              | N
                    +---------v----------+
                    |      reports       |
                    +--------------------+
                    | id (UUID, PK)      |
                    | report_code (UQ)   |  (e.g., SLC-2026-0042)
                    | user_id (UUID, FK) |
                    | category (VARCHAR) |
                    | description (TEXT) |
                    | status (rep_status)|
                    | latitude (DECIMAL) |
                    | longitude (DECIMAL)|
                    | gps_accuracy_meters|
                    | address_text (TEXT)|
                    | ward_village (TEXT)|  (Default: 'Macche, Belagavi')
                    | resolved_at (TZ)   |
                    | created_at (TZ)    |
                    | updated_at (TZ)    |
                    +----+---------+-----+
                         | 1       | 1
                         |         |
           +-------------+         +-------------+
           | 1                     | 1           | 1
           v N                     v 1           v N
+--------------------+   +--------------------+  +--------------------+
|       images       |   |    ai_analysis     |  |   status_history   |
+--------------------+   +--------------------+  +--------------------+
| id (UUID, PK)      |   | id (UUID, PK)      |  | id (UUID, PK)      |
| report_id (UUID,FK)|   | report_id (UUID,FK)|  | report_id (UUID,FK)|
| image_type (ENUM)  |   | image_id (UUID, FK)|  | old_status (ENUM)  |
| storage_path (TEXT)|   | streetlight_prob   |  | new_status (ENUM)  |
| file_size_bytes    |   | fault_category     |  | changed_by (UUID,FK|
| mime_type (VARCHAR)|   | fault_confidence   |  | remarks (TEXT)     |
| sha256_hash (CHAR) |   | severity_score     |  | created_at (TZ)    |
| metadata (JSONB)   |   | duplicate_risk     |  +--------------------+
| created_at (TZ)    |   | duplicate_of_id(FK)|
+--------------------+   | authenticity_risk  |
                         | authenticity_flags |
                         | raw_provider_resp  |
                         | created_at (TZ)    |
                         +--------------------+
```

---

## 2. Entity Descriptions

### `users`
Represents residents and administrators.
- `role`: Enum `RESIDENT` | `ADMIN`
- Passwords hashed with bcrypt (salt rounds = 10).
- Normalized unique email address.

### `sessions`
Server-side session registry supporting revocation, multi-device tracking, and expiry enforcement.
- `id`: UUID primary key
- `user_id`: Foreign key referencing `users(id)` ON DELETE CASCADE
- `token_hash`: SHA-256 hash of random session secret
- `user_agent`: Client device metadata
- `ip_address`: Request origin IP address
- `is_revoked`: Boolean flag updated to true on logout or security invalidation
- `expires_at`: Timestamp for session expiration (default 7 days)
- Indexed on `(user_id)`, `(token_hash)`, `(is_revoked)`, and `(expires_at)`
Core fault report logged by citizens in Macche, Belagavi.
- `report_code`: Friendly human-readable identifier (e.g. `SLC-MAC-0104`).
- `category`: `OUTAGE`, `FLICKERING`, `BROKEN_FIXTURE`, `DAY_BURNING`, `EXPOSED_WIRING`, `POLE_DAMAGE`, `OTHER`.
- `status`: `SUBMITTED`, `AI_REVIEW`, `PENDING_VERIFICATION`, `VERIFIED`, `IN_PROGRESS`, `RESOLVED`, `DUPLICATE`, `REJECTED`, `NEEDS_MORE_INFORMATION`.

### `images`
Metadata for securely stored image assets.
- `image_type`: `INITIAL_REPORT` | `REPAIR_EVIDENCE`
- Files stored on private disk with randomly generated UUID paths.
- `sha256_hash`: Used for integrity and quick perceptual duplicate clustering.

### `ai_analysis`
Results of hybrid automated analysis.
- `streetlight_detected`: Boolean
- `fault_category`: AI-predicted category
- `severity_score`: Float between 0.00 and 1.00
- `duplicate_risk`: Low / Medium / High
- `authenticity_risk`: Risk score between 0.00 and 1.00 with explanatory signals.

### `reports` (Phase 3 Workflow)
Core fault report logged by citizens in Macche, Belagavi.
- `report_code`: Friendly human-readable identifier (e.g. `SLC-2026-000001`), generated atomically via PostgreSQL sequence `report_code_seq`.
- `evidence_id`: UUID foreign key referencing `evidence_uploads(id)`.
- `category`: `OUTAGE`, `FLICKERING`, `BROKEN_FIXTURE`, `DAY_BURNING`, `EXPOSED_WIRING`, `POLE_DAMAGE`, `OTHER`.
- `status`: `SUBMITTED`, `AI_REVIEW`, `PENDING_VERIFICATION`, `VERIFIED`, `IN_PROGRESS`, `RESOLVED`, `DUPLICATE`, `REJECTED`, `NEEDS_MORE_INFORMATION`.
- `latitude`, `longitude`: Decimal coordinates inherited directly from verified staged evidence.
- `gps_accuracy_meters`: Decoded GPS accuracy radius from staged evidence.
- `address_text`: Optional resident-provided landmark or street address.
- `ward_village`: Default `'Macche, Belagavi'`.
- `resolved_at`: Timestamp populated automatically when transition to `RESOLVED` occurs.

### `evidence_uploads` (Phase 2 & Phase 3)
Staged photographic evidence and client GPS telemetry captured by residents prior to report submission.
- `id`: UUID primary key (`gen_random_uuid()`)
- `user_id`: Foreign key referencing `users(id)` ON DELETE CASCADE
- `report_id`: UUID foreign key referencing `reports(id)` populated when attached in transaction
- `storage_path`: Server-generated private disk path in `storage/private/`
- `mime_type`: Detected MIME type (`image/jpeg`, `image/png`, `image/webp`)
- `file_size_bytes`: Received file size in bytes (strictly <= 10 MB)
- `sha256_hash`: Authoritative SHA-256 hex digest of received binary bytes
- `width_px` / `height_px`: Decoded image dimensions
- `latitude` / `longitude`: Captured decimal GPS coordinates
- `gps_accuracy_meters`: Device-reported GPS accuracy radius in metres
- `client_captured_at`: Client-reported timestamp (marked as client evidence)
- `server_received_at`: Authoritative server arrival timestamp
- `is_outside_study_area`: Boolean flag if outside 15 km Macche study radius
- `distance_from_center_km`: Distance from Macche study centre (15.8617° N, 74.4578° E)
- `status`: `STAGED`, `ATTACHED`, `EXPIRED`, `DISCARDED`
- `expires_at`: Staging time-to-live timestamp (defaults to 24 hours, exempt from deletion when `ATTACHED`)
- Constraints:
  - `idx_reports_evidence_id_unique`: Unique partial index preventing the same staged evidence from ever being attached to two reports.
  - Foreign key bidirectional integrity between `reports(evidence_id)` and `evidence_uploads(report_id)`.

### `status_history`
Immutable audit log of all report status changes.
- Records `old_status`, `new_status`, admin `remarks`, actor `changed_by`, and actor name snapshot.
- Transition state machine strictly enforced at API barrier:
  `SUBMITTED → AI_REVIEW → PENDING_VERIFICATION → VERIFIED → IN_PROGRESS → RESOLVED`, plus exceptional branches (`NEEDS_MORE_INFORMATION`, `DUPLICATE`, `REJECTED`).

### `audit_logs`
System-wide security and administration action trail.
- Captures actions, IP addresses, user agents, target entities, and state transition details.

---

## 3. Phase 5 AI Pipeline Additions

### `ai_jobs`
Durable background job queue for asynchronous AI analysis tracking:
- `id`: UUID primary key (`gen_random_uuid()`)
- `report_id`: UUID unique foreign key referencing `reports(id)` ON DELETE CASCADE
- `status`: Enum `'PENDING'` | `'PROCESSING'` | `'COMPLETED'` | `'PARTIAL'` | `'FAILED'`
- `attempt_count`: Integer tracking executions (default: 0)
- `max_attempts`: Integer maximum retries before terminal failure (default: 3)
- `next_retry_at`: Timestamp for exponential backoff scheduling
- `locked_at`: Timestamp set when claimed by a worker (auto-expires after 5 minutes)
- `locked_by`: Worker instance identifier (e.g. `api-inproc-worker` or hostname)
- `started_at`, `completed_at`: Timestamps for performance auditing
- `error_category`, `error_message`: Sanitized error diagnostics
- Concurrency strategy: Protected by `FOR UPDATE SKIP LOCKED` query in PostgreSQL.

### `ai_analysis` (Enhanced in Phase 5)
Expanded relational and JSONB storage for explainable multi-signal AI results:
- `report_id`: Unique foreign key referencing `reports(id)`
- `job_id`: Foreign key referencing `ai_jobs(id)`
- `visual_findings`: JSONB structured `VisionFinding` (presence, visible categories, observations, severity, limitations, model telemetry).
- `authenticity_findings`: JSONB structured `AuthenticityFinding` (dedicated detector score, model, state, explanation).
- `duplicate_findings`: JSONB structured `DuplicateFinding` (exact SHA-256 matches, perceptual dHash candidate matches, spatial distances).
- `composite_risk_score`: Heuristic numeric score [0.0 - 1.0].
- `composite_risk_level`: Heuristic risk level (`LOW_RISK`, `MEDIUM_RISK`, `HIGH_RISK`, `INCONCLUSIVE`, `NOT_CONFIGURED`).
- `summary_resident`: Plain-language explanation for citizen residents.
- `technical_notes_admin`: Detailed telemetry and diagnostics for municipal staff.
- `review_state`: Enum `'PENDING'` | `'CONFIRMED'` | `'INCONCLUSIVE'` | `'FURTHER_INSPECTION_REQUIRED'` | `'REJECTED'`.
- `reviewed_by`: Foreign key referencing `users(id)` of the reviewing administrator.
- `reviewed_at`: Timestamp of administrator decision.
- `review_remarks`: Justification or field inspection remarks recorded by administrator.

### `evidence_uploads.phash` & `images.phash`
- Added 64-bit perceptual hash column (`VARCHAR(64)`) to both tables for spatial and visual similarity matching.
- Indexed with B-tree index for efficient similarity scanning.


