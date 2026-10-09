# Streetlight Care — Testing Strategy

## 1. Testing Layers

1. **Unit & Schema Tests**:
   - `packages/shared/test/shared.test.ts`: Zod schema validation, phone formatting, coordinate bounds.
2. **API & System Tests**:
   - `apps/api/test/app.test.ts`: Health check, 404 responses, service availability.
3. **Authentication & Authorization Integration Tests**:
   - `apps/api/test/auth.test.ts`: Tested against isolated test database (`streetlight_care_test`):
     1. Valid resident registration.
     2. Invalid email/password Zod validation.
     3. Duplicate email 409 rejection.
     4. Successful login and session cookie creation.
     5. Incorrect credentials 401 rejection.
     6. Logout and server-side session revocation.
     7. Session restoration via `GET /auth/me`.
     8. Expired-token 401 rejection.
     9. Attempted resident-to-admin privilege escalation neutralization.
     10. Resident blocked from admin APIs (403 Forbidden).
     11. Administrator permitted to access admin APIs (200 OK).
     12. Passwords and hashes stripped from all responses.
     13. Unauthenticated requests to protected endpoints blocked (401).
     14. Cross-site origin protection (CSRF) enforcement.
4. **Evidence Capture & Storage Integration Tests (Phase 2)**:
   - `apps/api/test/evidence.test.ts`: Tested against isolated test database (`streetlight_care_test`):
     1. Unauthenticated users cannot upload evidence (401).
     2. Authenticated resident can upload valid image (201).
     3. Malformed image bytes are rejected (400).
     4. Fake `.jpg` with plain text content rejected via magic byte inspection (400).
     5. Oversized files (>10MB) rejected (400).
     6. Unsupported image formats (e.g. GIF) rejected (400).
     7. Server-generated storage UUID names are used, discarding client filename.
     8. Authoritative SHA-256 digest is calculated from received bytes.
     9. Evidence ownership is enforced; owner can retrieve metadata and image.
     10. Other residents cannot retrieve private evidence (403 Forbidden).
     11. Unauthorized requests to image retrieval return 401.
     12. Client-supplied ownership fields cannot override authenticated session user.
     13. Invalid coordinates (-90 > lat > 90) and accuracy values rejected.
     14. Geofence evaluation flags locations outside Macche study area with a warning.
     15. Administrator can access any evidence image for verification.
     16. Missing image payload rejected with clear error.
     17. Existing health endpoint remains healthy with database active.
5. **End-to-End (E2E) Browser Verification**:
   - `scripts/verify_phase2.mjs` (Playwright automated suite):
     - Unauthenticated access to `/capture` blocked by security gate.
     - Resident sign-in and navigation to capture interface.
     - Live viewfinder display with target reticle, HUD status, and camera switch controls.
     - High-accuracy GPS telemetry acquisition, display, and accuracy gauge (±4.2m).
     - Captured photo preview with file size, retake button, and "Use This Photo" confirmation.
     - Staged upload confirmation (`POST /api/v1/evidence`), returning Evidence UUID and SHA-256 digest.
     - Authenticated image streaming verification via `GET /api/v1/evidence/:id/image`.
     - Cross-resident 403 Forbidden and unauthenticated 401 isolation verified.

---

## 2. Test Execution Commands
- Run all workspace tests: `npm test`
- Run API unit & integration tests: `npm run test -w apps/api`
- Run Shared package tests: `npm run test -w packages/shared`
- Run Phase 2 E2E Browser verification: `node scripts/verify_phase2.mjs`

