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
