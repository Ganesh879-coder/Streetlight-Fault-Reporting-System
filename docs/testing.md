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
4. **End-to-End (E2E) Browser Verification**:
   - Browser subagent verifies registration form, instant dashboard redirection, persistent session after page refresh, logout session clearing, and administrator authentication console with live `/api/v1/admin/ping` checks.

---

## 2. Test Execution Commands
- Run all workspace tests: `npm test`
- Run API unit & integration tests: `npm run test -w apps/api`
- Run Shared package tests: `npm run test -w packages/shared`
