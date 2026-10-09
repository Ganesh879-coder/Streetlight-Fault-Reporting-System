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

### `status_history`
Immutable audit log of all report status changes.
- Records `old_status`, `new_status`, admin `remarks`, and actor `changed_by`.

### `audit_logs`
System-wide security and administration action trail.
- Captures actions, IP addresses, user agents, and target entities.
