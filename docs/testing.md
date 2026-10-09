# Streetlight Care — Testing Strategy

## 1. Testing Layers

1. **Unit Tests**:
   - Validation schemas (Zod) in `packages/shared`.
   - Security utilities: magic number checking, hash generation, geofence calculation.
   - AI score synthesis logic and risk calculations.

2. **Integration Tests**:
   - API endpoints with Supertest / Express test runner.
   - Authentication flow (registration, JWT generation, protected routes).
   - Report creation, image upload validation, status state machine.

3. **End-to-End (E2E) & Browser Verification**:
   - Browser agent tests for PWA flow: Camera capture simulation, GPS acquisition, report submission.
   - Admin flow: Map rendering, report filtering, status transition update.

---

## 2. Test Execution Commands
- Run all workspace tests: `npm test`
- Run API unit & integration tests: `npm run test -w apps/api`
- Run Shared package tests: `npm run test -w packages/shared`
