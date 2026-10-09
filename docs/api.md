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

### Authentication (`/api/v1/auth`)
- `POST /api/v1/auth/register`: Citizen registration (name, email, phone, password).
- `POST /api/v1/auth/login`: Authenticate and receive JWT + user profile.
- `GET /api/v1/auth/me`: Fetch current authenticated user.

### Reports (`/api/v1/reports`)
- `POST /api/v1/reports`: Submit new fault report with image, GPS, category, description.
- `GET /api/v1/reports`: List user reports (citizens see own reports; admins see all reports).
- `GET /api/v1/reports/:id`: Get full report details, AI review, and status timeline.
- `GET /api/v1/reports/:id/image`: Authenticated streaming retrieval of the uploaded image.

### Admin Actions (`/api/v1/admin`)
- `GET /api/v1/admin/stats`: Aggregate counts (total, pending, verified, resolved, duplicate risk).
- `GET /api/v1/admin/reports`: Filter and search reports across Macche, Belagavi.
- `PATCH /api/v1/admin/reports/:id/status`: Transition report status, add remarks, append to history.
- `POST /api/v1/admin/reports/:id/resolution`: Mark resolved with optional repair image proof.
