# Phase 7 — Final Testing, Security & Production Readiness Report

- **Project:** Streetlight Care — AI-Assisted Streetlight Fault Reporting & Monitoring System (Belagavi City / Macche Pilot)
- **Branch:** `feat/phase7-production-readiness`
- **Base Commit:** `7c491ac0a195b16315291d02ea0245852abb32d8` (`master`)
- **Cloud Deployment Status:** NOT DEPLOYED YET (All production configurations & local verification gates completed locally; cloud provisioning executes in Phase 8)

---

## 1. Zero-Cost Academic & Community Hosting Architecture (`$0/mo` Default)

| Tier | Target Service | Free Tier Spec & Cold-Start Caveats | Optional Paid Upgrade (SLA) |
|---|---|---|---|
| **Frontend (React + Vite PWA)** | **Vercel Hobby** ([vercel.json](file:///C:/streetlight-fault-system/vercel.json)) | `$0/mo` (non-commercial civic/academic use). `/api/(.*)` rewrite routes API requests **same-origin** to Render so auth cookies remain first-party (`HttpOnly; Secure; SameSite=Lax`) without cross-site third-party cookie rejection. | Vercel Pro (`$20/mo`) |
| **Express Backend API (`apps/api`)** | **Render Free Web Service** (`plan: free`, [render.yaml](file:///C:/streetlight-fault-system/render.yaml)) | `$0/mo`, `512 MB` RAM, `750` free hours/mo. **Cold-start limitation:** Sleeps after 15 minutes of inactivity (~30–60s first-request wakeup delay). Uses `npm run start -w apps/api`. | Render Starter (`$7/mo`, always-on) |
| **Python AI Microservice (`apps/ai-service`)** | **Render Free Web Service (Docker)** (`plan: free`, [Dockerfile](file:///C:/streetlight-fault-system/apps/ai-service/Dockerfile)) | `$0/mo`, `512 MB` RAM. Measured local RSS with both ONNX models + `1280x960` `/analyze` calls is **181.10 MB current / 209.25 MB peak** (>300 MB headroom inside `512 MB`), `--workers 1`, `MAX_CONCURRENT_INFERENCE=2`. **Cold-start limitation:** Sleeps after 15m idle; Express safely falls back to `ANALYSIS_UNAVAILABLE` (`MANUAL_VERIFICATION`) during wakeup/timeout without blocking citizen reports. Note: `type: pserv` requires paid plans, so Free tier uses `type: web` protected by mandatory `AI_SERVICE_SHARED_SECRET`. | Render Starter (`$7/mo`, always-on / private network) |
| **PostgreSQL & Private Storage** | **Supabase Free** | `$0/mo`: `500 MB` PostgreSQL + `1 GB` Object Storage (`private-evidence` bucket, `public = false`). **Pause caveat:** Free Supabase projects pause after 7 days of zero traffic. Uses Session Pooler (`port 5432`, `DB_SSL=true`, `max=15`, `connectionTimeoutMillis=5000`, `statement_timeout=15000`). | Supabase Pro (`$25/mo`, no idle pause) |

---

## 2. Security & Hardening Improvements Completed

1. **Startup Fail-Fast Config Validation (`apps/api/src/config/index.ts`):**
   - `validateProductionConfig()` refuses startup in `NODE_ENV=production` when default/short `JWT_SECRET` (`< 32` chars) is set, database credentials are missing, `CORS_ORIGINS` contains `*`, Supabase storage lacks credentials, or `REAL_LOCAL` AI lacks `AI_SERVICE_URL` / strong `AI_SERVICE_SHARED_SECRET`.
2. **Cookies, Reverse Proxy Trust, CORS & CSRF (`app.ts`, `authController.ts`, `authMiddleware.ts`):**
   - Enabled `app.set('trust proxy', 1)` and bounded JSON body size to `1 MB` (`express.json({ limit: '1mb' })`, while multipart evidence images validate up to `10 MB` via Multer).
   - Strict multi-origin CORS (`callback(null, false)` on disallowed origins; never returns `*` with `credentials: true`).
   - Fixed substring CSRF bypass (`!requestOrigin.includes('localhost')`, which matched domains like `https://localhost.evil.com`) to parse `new URL(origin).hostname` strictly and permit localhost **only outside `production`**, added CSRF protection to `/api/v1/auth/logout`, and added `registerRateLimiter`.
   - Unified `COOKIE_SAME_SITE`, `COOKIE_SECURE`, and `COOKIE_DOMAIN` across login/register/logout and cookie clearing paths.
3. **Production Error Handling & Health Redaction (`errorHandler.ts`, `healthService.ts`):**
   - Clean HTTP `400` (`MALFORMED_JSON`), `413` (`PAYLOAD_TOO_LARGE` / `FILE_TOO_LARGE`), `503` (`DATABASE_UNAVAILABLE`), and `500` responses in `production` (stack traces and filesystem paths hidden; `/api/v1/health` exposes `"local"` or `"supabase"` instead of directory paths).
4. **AI Microservice Security & Model Distribution (`apps/ai-service/`):**
   - Enforces fail-closed `503` in `AI_ENV=production` if `AI_SERVICE_SHARED_SECRET` is unset, timing-safe `hmac.compare_digest` check on `X-AI-Service-Token`, disabled `/docs`/`/openapi.json` in `production`, and `asyncio.Semaphore(MAX_CONCURRENT_INFERENCE)`.
   - Both ONNX models (`MobileNetV3-Small` and `SSDLite320-MobileNetV3-Large`, weights licensed **BSD-3-Clause** via PyTorch/TorchVision; labels **CC-BY-4.0** COCO / ImageNet research taxonomy) exclude ~2+ GB PyTorch dependencies from `requirements-docker.txt` and are verified against [MODEL_MANIFEST.json](file:///C:/streetlight-fault-system/apps/ai-service/models/MODEL_MANIFEST.json) SHA-256 digests via [verify_models.py](file:///C:/streetlight-fault-system/apps/ai-service/scripts/verify_models.py) at Docker build time.
   - **Pending Cloud Verification Notice:** Local Windows host does not have `docker` installed (`docker` CLI unavailable), so actual Linux Docker container build & runtime inference remain pending Phase 8 execution on Render/Docker host.

---

## 3. Private Storage Adapter & Database Verification

- **Pluggable Storage (`apps/api/src/services/storage/storageProvider.ts`):**
  - `LocalPrivateStorageProvider` keeps local disk storage functional with `sanitizeStorageKey()` path traversal protection and DB-error cleanup.
  - `SupabasePrivateStorageProvider` implements private REST uploads, authenticated Express proxy downloads (never exposing public buckets or `SUPABASE_SERVICE_ROLE_KEY`), delete rollback, and `checkHealth()` rejecting `public = true` buckets.
  - **Cloud Verification Boundary:** Supabase adapter behavior is verified locally via mocked HTTP fetch unit tests; live cloud Supabase integration will execute once cloud credentials are provisioned in Phase 8.
- **Phase 6 Backups Intact:** Zero schema migrations added in Phase 7; verified `.tools/backups/phase6_final/` (`streetlight_care_phase6_complete_20261208_230324.dump`, `84,006` bytes; `private_evidence_phase6_20261208_230324.zip`, `429,769` bytes; `CHECKSUMS_SHA256.txt`) remains intact.

---

## 4. Remaining Dependency Security Advisories (`npm audit --omit=dev`)

Applied non-breaking `npm audit fix` (patching **`body-parser <1.20.9` HIGH DoS** and **`qs` MODERATE DoS**) and uninstalled unused `react-router-dom` from `apps/web` (removing **`react-router` HIGH** + **`react-router-dom` MODERATE**).

**`5` Remaining Production Advisories (`2 moderate`, `2 high`, `1 critical`) — Actual Exposure Assessment:**
1. **`zod@3.25.76` (HIGH — `GHSA-mrhx-c7xc-m3w5`: oversized constrained collection memory exhaustion, range `<4.6.6`, fix requires breaking major `zod@4.6.7`):**
   - **Actual App Exposure:** Direct schema audit across `packages/shared/src` confirms **zero HTTP request body validation schemas** (`RegisterUserSchema`, `LoginUserSchema`, `CreateReportSchema`, `UpdateProfileSchema`, `CreateStreetlightSchema`, `BulkImportStreetlightsSchema`, `AssignWorkOrderSchema`, `CompleteWorkOrderSchema`, `ReviewWorkOrderSchema`, `ReviewAiAnalysisSchema`) validate user-supplied `z.array()`, `z.set()`, or `z.map()` collections with `.min()`/`.max()` collection bounds. (`z.array` exists only in internal AI output schema definitions in `types/ai.ts`, none using constrained `.min()`/`.max()` length bounds). Mitigated cleanly without breaking `zod@3` contracts, plus `1 MB` JSON limit at Express.
2. **`tar@6.2.1` (CRITICAL), `@mapbox/node-pre-gyp@1.0.11` (HIGH), `rimraf@3.0.2` (MODERATE), `glob@7.2.3` (MODERATE) via `bcrypt@5.1.1` (fix requires breaking `bcrypt@6.0.0` or `npm audit fix`):**
   - **Actual App Exposure:** Strictly install-time binary setup helpers for native `bcrypt@5.1.1`; **zero code from `tar`, `rimraf`, `glob`, or `@mapbox/node-pre-gyp` executes at runtime in the API server**.
3. **Verdict:** Zero unmitigated runtime-exploitable CRITICAL or HIGH vulnerabilities block civic/academic pilot deployment.

---

## 5. Performance, Accessibility & Map Policy

- **Bundle Splitting (`apps/web/src/App.tsx`):** `React.lazy` + `<Suspense>` cut initial entry JS `dist/assets/index-*.js` from `361.37 kB` (`85.66 kB` gzip) down to `162.20 kB` (`41.58 kB` gzip, `-55%`).
- **Accessibility & Viewports:** `:focus-visible` `2px` outlines and `@media (max-width: 380px)` rules verified across `360px`, `390px`, `768px`, `1024px`, and `1440px`.
- **Map Policy & Synthetic Data:** OpenStreetMap attribution verified (`MaccheMap.tsx`). Public high-traffic production sites must switch away from volunteer-hosted `tile.openstreetmap.org` per OSM Tile Usage Policy. Synthetic 19 poles / 4 technicians remain clearly labeled; field AI accuracy remains `NOT_EVALUATED`.

---

## 6. Final Verification Summary (`188 / 188` Passed + Production Smoke Simulation)

- **Shared Package (`npm --prefix packages/shared test`):** `8 / 8` passed.
- **Python AI Microservice (`pytest apps/ai-service/tests -v`):** `4 / 4` passed (`1` upstream Starlette `httpx` warning).
- **Backend Integration & Security (`scripts/run_all_backend_tests.ps1`, 12 suites on `streetlight_care_test`):** **`111 / 111` passed** (`app` 3, `auth` 14, `evidence` 17, `reports` 23, `admin` 9, `ai` 22, `streetlights` 5, `residentPortal` 4, `maintenanceSecurity` 4, `technicianPortal` 4, `realAiIntegration` 2, `phase7Production` 4).
- **Playwright Browser Verification (`scripts/run_all_browser_suites.ps1`, 8 suites on `streetlight_care_browser_test`):** **`65 / 65` passed** (Map 12, Resident Portal 8, Registration Fix 7, Phase 4 Admin 10, Full E2E 5, Phase 5 Technician & Inventory 10, Phase 6 Real Local ONNX AI 8, Phase 7 Production & Multi-Viewport 5).
- **Production Build Smoke Simulation:** Compiled `dist/index.js` + `vite preview` + production `uvicorn` passed `/api/v1/health`, `/docs` `404`, `/models` `401`, `HttpOnly; SameSite=Lax`, and malicious origin `403`.
- **Production Builds:** `packages/shared`, `apps/api`, and `apps/web` exited `0`.
