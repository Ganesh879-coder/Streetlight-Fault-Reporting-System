# Streetlight Care — Security Architecture & Guidelines

## 1. Zero Trust Client Principles
The application operates on the strict principle that client data must be verified on the server:
- **Client Filenames**: Discarded upon upload. Storage names are randomly assigned UUIDs.
- **Client MIME Types**: Discarded as an untrusted hint. File content is verified via binary signatures (magic numbers).
- **Client Roles**: Roles are never parsed from client-side state. Roles are determined by server-verified JWT claims issued after authentication.
- **Report Lifecycle Transitions**: Citizens cannot alter status once submitted; only authorized administrative endpoints may invoke status transitions.
- **GPS Coordinates**: Subject to geofence validation and sanity checks against Macche, Belagavi boundary bounds.

---

## 2. Secure Image Processing Pipeline
```
[Client Upload Request]
       │
       ▼
[Rate Limiting & Content-Length Check] (Max 10MB)
       │
       ▼
[Memory/Temp Stream Intake]
       │
       ├─► Binary Magic-Number Check: Ensure bytes match JPEG, PNG, or WebP signatures
       ├─► Compute SHA-256 Checksum: Store in DB for deduplication & integrity
       ├─► Strip / Extract EXIF: Parse capture timestamp and metadata safely
       ▼
[Write to storage/private/<uuid>.<ext>]
       │
       ▼
[File Access Control]: Private directory. Direct URL access is blocked.
Access requires valid authenticated session through GET /api/v1/reports/:id/images/:imageId.
```

---

## 3. Defense-in-Depth Mechanisms
1. **HTTP Security Headers**: Enforced via `helmet` (HSTS, CSP, X-Frame-Options, X-Content-Type-Options).
2. **Rate Limiting**:
   - Authentication endpoints: 5 attempts per 15 minutes.
   - Report submission: 10 reports per hour per IP/user.
   - General API: 100 requests per minute per IP.
3. **Database Security**:
   - Parameterized queries via `pg` pool to prevent SQL injection.
   - Least-privilege database user.
4. **Environment Isolation**:
   - All credentials (`JWT_SECRET`, database passwords, AI API keys) are injected via process environment variables.
   - Never committed to source control.
