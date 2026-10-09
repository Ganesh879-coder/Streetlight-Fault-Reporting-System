# Streetlight Care — Security Architecture & Guidelines

## 1. Zero Trust Client Principles
The application operates on the strict principle that client data must be verified on the server:
- **Client Filenames**: Discarded upon upload. Storage names are randomly assigned UUIDs.
- **Client MIME Types**: Discarded as an untrusted hint. File content is verified via binary signatures (magic numbers).
- **Client Roles**: Roles are never parsed from client-side state. Roles are determined by server-verified JWT claims issued after authentication.
- **Report Lifecycle Transitions**: Citizens cannot alter status once submitted; only authorized administrative endpoints may invoke status transitions.
- **GPS Coordinates**: Subject to geofence validation and sanity checks against Macche, Belagavi boundary bounds.

---

## 2. Secure Image Processing Pipeline (Phase 2)
```
[Client Upload Request: POST /api/v1/evidence]
       │
       ▼
[Multer 10MB Limit & Memory Buffer Intake]
       │
       ├─► Buffer Byte Size Check (20 bytes <= length <= 10 MB)
       ├─► Binary Magic-Number Inspection:
       │     • JPEG: 0xFF 0xD8 0xFF
       │     • PNG:  0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A
       │     • WebP: 'RIFF' (0x52 0x49 0x46 0x46) + 'WEBP' (0x57 0x45 0x42 0x50)
       ├─► Dimension & Decompression Bomb Protection:
       │     • Width & Height >= 1 px
       │     • Max dimension <= 12,000 px
       ├─► Compute Authoritative SHA-256 Digest of received bytes
       ▼
[Write to storage/private/<random-uuid>.<ext>]
       │
       ▼
[Strict Authorization Barrier]:
       • GET /api/v1/evidence/:id
       • GET /api/v1/evidence/:id/image
       Accessible ONLY by the authentic evidence owner or verified ADMIN.
       Other authenticated residents receive 403 Forbidden.
       Unauthenticated visitors receive 401 Unauthorized.
       Public static file mounting is strictly disabled.
```

---

## 3. Defense-in-Depth Mechanisms
1. **HTTP Security Headers**: Enforced via `helmet` (HSTS, CSP, X-Frame-Options, X-Content-Type-Options).
2. **Session Security & Storage**:
   - Authentication tokens are delivered strictly via **`HttpOnly` cookies** with `SameSite=Lax`.
   - Never stored in browser `localStorage` or `sessionStorage` (preventing XSS token exfiltration).
   - Server-side session record in `sessions` table allows instant session revocation on logout.
   - On every authenticated request, the user's role and active status are verified directly against PostgreSQL.
3. **Privilege Escalation Protection**:
   - Public registration strictly enforces `role = 'RESIDENT'` regardless of client payloads.
   - Administrators cannot register through public interfaces; provisioned only via protected environment-variable CLI (`npm run seed:admin`).
   - Passwords and hashes are strictly stripped from all API outputs.
4. **Rate Limiting & CSRF**:
   - Authentication endpoints: 5 failed attempts per 15 minutes before temporary lockout.
   - Mutating state requests (`POST`, `PUT`, `PATCH`, `DELETE`) validate `Origin` and `Referer` headers against authorized origins.
5. **Database Security**:
   - Parameterized queries via `pg` pool to prevent SQL injection.
   - Least-privilege database user.
6. **Environment Isolation**:
   - All credentials (`JWT_SECRET`, database passwords, AI API keys, admin seed passwords) are injected via process environment variables.
   - Never committed to source control.

---

## 4. Report Submission & Ownership Security (Phase 3)
1. **Session-Derived Identity**:
   - In `POST /api/v1/reports`, author identity (`user_id`) is strictly extracted from the authenticated session context. Client payloads attempting to supply foreign user IDs are rejected or ignored.
2. **Atomic Single-Use Evidence Invariant**:
   - Staged evidence records are locked using `SELECT ... FOR UPDATE` within a PostgreSQL transaction.
   - A unique partial index (`idx_reports_evidence_id_unique`) guarantees at the database engine level that an evidence upload can never be simultaneously or sequentially linked to multiple reports.
   - Cross-resident evidence hijacking is blocked (403 Forbidden).
3. **Data Access Isolation**:
   - `GET /api/v1/reports/my` filters strictly by authenticated `user_id`.
   - `GET /api/v1/reports/:id` verifies report ownership: an authenticated resident attempting to view another resident's report receives 403 Forbidden.
   - Only users with verified `ADMIN` role can access the full community report queue (`GET /api/v1/admin/reports`).
4. **Immutable State Transition Audit**:
   - Citizens cannot modify report status post-submission.
   - Status updates require `ADMIN` role authentication (`PATCH /api/v1/admin/reports/:id/status`).
   - Every status update enforces state machine rules (`ALLOWED_STATUS_TRANSITIONS`), requires non-empty remarks, and commits an immutable entry in `status_history` and `audit_logs`.

