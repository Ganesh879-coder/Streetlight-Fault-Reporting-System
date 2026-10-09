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

