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
5. **Fault Reporting & Resident Tracking Integration Tests (Phase 3)**:
   - `apps/api/test/reports.test.ts`: Tested against isolated test database (`streetlight_care_test`):
     1. Unauthenticated report creation is rejected with 401.
     2. An authenticated resident can create a report with valid staged evidence (201).
     3. A unique report code is generated adhering to `SLC-YYYY-XXXXXX` convention.
     4. Initial status is strictly `SUBMITTED` (no fake AI review claims).
     5. Report and initial `status_history` entry are committed atomically together.
     6. The same evidence cannot be attached to multiple reports (409 Conflict).
     7. Expired evidence is rejected with 400 Bad Request.
     8. Another resident cannot attach evidence belonging to a different user (403 Forbidden).
     9. Client-supplied owner fields cannot override authenticated session user.
     10. Invalid category and description are rejected by Zod validation.
     11. Missing or non-existent evidence IDs are rejected with 404.
     12. Transaction rollback leaves no partial report when failure occurs.
     13. Concurrent submissions generate unique report codes without collision.
     14. Residents can list their own reports via `GET /api/v1/reports/my`.
     15. Residents cannot retrieve another resident's report (403 Forbidden).
     16. Residents cannot list all reports (blocked from admin routes: 403 Forbidden).
     17. Residents cannot update report statuses (403 Forbidden).
     18. Authorized administrators can list reports via `GET /api/v1/admin/reports`.
     19. Authorized administrators can update report status with permitted transitions.
     20. Invalid status transitions are rejected with 400 Bad Request.
     21. Every successful status change produces an immutable record in `status_history`.
     22. Existing evidence retrieval permissions still work for attached reports.
     23. Existing health and auth endpoints remain unaffected.
6. **Phase 5 Hybrid AI & Authenticity Integration Tests**:
   - `apps/api/test/ai.test.ts`: Tested against isolated test database (`streetlight_care_test`):
     1. Analysis is queued in `ai_jobs` when a new report is submitted.
     2. Report submission does not block or wait for slow vision provider.
     3. An enabled vision provider returns a validated result conforming to strict Zod schemas.
     4. Missing credentials produce `NOT_CONFIGURED` without fabricated success.
     5. External processing disabled (`AI_EXTERNAL_PROCESSING_ENABLED=false`) prevents external provider network calls.
     6. Timeouts and external failures produce safe `FAILED` / `UNAVAILABLE` failure states.
     7. A failed job can be retried within the configured limit (`max_attempts = 3`).
     8. Two workers cannot claim the same job concurrently (`FOR UPDATE SKIP LOCKED`).
     9. Reprocessing a report does not create duplicate analyses or duplicate status-history entries.
     10. Exact SHA-256 duplicate detection works across reports.
     11. Perceptual duplicate detection works on controlled test images (64-bit dHash Hamming distance).
     12. Geographic candidate filtering excludes reports outside configured spatial radius (250m).
     13. Missing GPS coordinates do not crash the pipeline and mark geographic signal `UNAVAILABLE`.
     14. A detector's AI-generated-image score is preserved and normalized into provisional risk levels.
     15. Missing EXIF metadata does not alone produce high risk.
     16. A location outside Macche is flagged as a location discrepancy, not proof of fraud.
     17. The composite risk index never claims proof of authenticity.
     18. Residents cannot retrieve another resident's AI telemetry (403 Forbidden).
     19. Residents cannot alter human-review decisions (403 Forbidden).
     20. Admin review is persisted with the correct actor and timestamp.
     21. Failed or inconclusive analysis does not reject a report.
     22. Existing authentication, evidence, reporting, admin and map tests still pass.
7. **End-to-End (E2E) Browser Verification Suites**:
   - `scripts/verify_phase2.mjs`: Phase 2 capture, GPS telemetry, and evidence staging.
   - `scripts/verify_phase3.mjs`: Complete Phase 3 resident reporting, receipt generation, My Reports tracking, report detail timeline, and admin status updates.
   - `scripts/verify_phase5.mjs`: Phase 5 resident advisory card, admin 4-area telemetry console, and human review submission.

---

## 2. Test Execution Commands
- Run all workspace tests: `npm test`
- Run API unit & integration tests: `npm run test -w apps/api` (**88 tests passing, 0 failures**)
- Run Shared package tests: `npm run test -w packages/shared` (3 tests passing)
- Run Phase 5 E2E Browser verification: `node scripts/verify_phase5.mjs`



