# Streetlight Care — Project Progress & Milestone Tracker

## Status Overview
- **Project**: Streetlight Care — AI-Assisted Streetlight Fault Reporting and Monitoring System for Macche, Belagavi
- **Current Milestone**: Phase 3 (Fault Reporting & Resident Tracking) — COMPLETED

---

## Milestones & Phasing

- [x] **Phase 0: Foundation, Architecture & Monorepo Setup**
  - [x] Repository initialization & Git tracking
  - [x] Monorepo workspace configuration (`apps/api`, `apps/web`, `packages/shared`, `storage/private`)
  - [x] Agent guidelines (`AGENTS.md`) and project rules
  - [x] Complete technical specifications in `docs/`
  - [x] Docker Compose PostgreSQL setup
  - [x] Database migrations & schema definition
  - [x] Shared TypeScript package initialization
  - [x] Express API with health check endpoint & database readiness
  - [x] React + Vite + TypeScript PWA foundation with civic design system
  - [x] Verification of frontend and backend local execution

- [x] **Phase 1: Authentication & User Management**
  - [x] PostgreSQL 16 database verification & connection resolution
  - [x] Migration 002: Server-side session & token revocation schema
  - [x] JWT authentication with bcrypt password hashing (10 salt rounds)
  - [x] Zero-trust resident registration (`role = RESIDENT` strictly enforced)
  - [x] Secure login with attempt rate limiting & HTTP-only cookies
  - [x] Server-side logout with session invalidation
  - [x] Administrator provisioning CLI script (`npm run seed:admin`)
  - [x] Role-based authorization middleware (`requireAuth`, `requireRole`, `validateOriginCsrf`)
  - [x] React AuthContext with session restoration after page refresh
  - [x] Modern, responsive `/login`, `/register`, resident dashboard & admin console
  - [x] Removal of demonstration role switcher
  - [x] Automated 14-point test suite on isolated test database
  - [x] End-to-end browser session & role verification

- [x] **Phase 2: Camera, GPS & Evidence Capture Engine**
  - [x] Migration 003: `evidence_uploads` table with UUID, owner, SHA-256, coordinates, study-area flags, TTL
  - [x] Live WebRTC camera viewfinder with environment (rear) camera preference and front toggle
  - [x] Audio disabled (`audio: false`), track lifecycle cleanup on close/unmount
  - [x] Still canvas frame capture with high-quality JPEG compression
  - [x] Photo preview, retake action, and explicit "Use This Photo" confirmation
  - [x] Accessible file input fallback for unavailable cameras/unsupported environments
  - [x] High-accuracy Geolocation API module with accuracy meter (±m) and timestamp
  - [x] Imprecise GPS variance warnings (>40m) and clear error/retry handling
  - [x] Haversine geofence calculation against Macche study area (15.8617° N, 74.4578° E)
  - [x] Boundary warning without hard-blocking submissions outside study area
  - [x] Secure backend staging API (`POST /api/v1/evidence`) with 10MB limit
  - [x] Magic number file signature validation (JPEG, PNG, WebP) and dimension validation
  - [x] Private filesystem storage (`storage/private/`) with server-generated random UUID names
  - [x] Authoritative server-side SHA-256 digest computation from received bytes
  - [x] Strict session owner binding; client-supplied ownership fields overridden
  - [x] Authenticated evidence image streaming (`GET /api/v1/evidence/:id/image`) with 401/403 guards
  - [x] 17 automated integration tests in `apps/api/test/evidence.test.ts` (34 total API tests passing)
  - [x] Playwright end-to-end browser verification (`scripts/verify_phase2.mjs`) passing with screenshots

- [x] **Phase 3: Fault Reporting & Tracking Workflow**
  - [x] Migration 004: `report_code_seq` sequence, `reports.evidence_id`, bidirectional FKs, unique partial index `idx_reports_evidence_id_unique`
  - [x] Transactional report creation (`POST /api/v1/reports`) with row locking (`SELECT ... FOR UPDATE`), staged evidence validation, atomic report code generation (`SLC-YYYY-XXXXXX`), and atomic `status_history` logging
  - [x] Resident report APIs: `GET /api/v1/reports/my` (paginated list) and `GET /api/v1/reports/:id` (full detail with status history timeline and 403 authorization guard)
  - [x] Minimal administrative report queue (`GET /api/v1/admin/reports`) and status transition API (`PATCH /api/v1/admin/reports/:id/status`) enforcing state machine transitions, remarks validation, and audit logging
  - [x] Frontend `NewReportPage`: category selector, description, landmark, staged evidence summary, submission receipt with report code
  - [x] Frontend `ReportsPage`: resident report list with active/resolved filter tabs, relative timestamps, and status pills
  - [x] Frontend `ReportDetailPage`: report details, streamed evidence image, coordinates with OpenStreetMap link, SHA-256 digest, and status timeline
  - [x] Frontend `AdminDashboard`: live report queue table and interactive status transition modal with allowed target status dropdown and required remarks
  - [x] Frontend `CapturePage`: seamless transition from staged receipt to report submission
  - [x] 23 integration tests in `apps/api/test/reports.test.ts` (57 total API tests passing)
  - [x] Playwright E2E browser verification script (`scripts/verify_phase3.mjs`) passing with 6 screenshot artifacts

- [x] **Phase 4: Admin Management Dashboard & Interactive Map**
  - [x] Admin metrics & analytics dashboard (`GET /api/v1/admin/stats` with 5 KPI cards, breakdown, & 7-day trend chart)
  - [x] Interactive Leaflet map with fault pins in Macche (`15.8617° N, 74.4578° E`, status badges, hazard beacon pulsing, drawer inspector)
  - [x] Search, filter, and triage system (keyword search across code/desc/resident/address, status & category multi-filters)
  - [x] Status updates with mandatory remarks & history logging (`PATCH /api/v1/admin/reports/:id/status` with `status_history`)
  - [x] Before/after repair evidence recording (`POST /api/v1/admin/reports/:id/resolution` and dual photo comparison stack)

- [x] **Phase 5: Hybrid AI Analysis & Authenticity Risk Pipeline**
  - [x] Migration 006: `ai_jobs` durable queue table, `phash` column on `evidence_uploads` & `images`, expanded `ai_analysis` schema
  - [x] Shared TypeScript contracts & Zod schemas (`IVisionProvider`, `IAuthenticityProvider`, `AiJobRecord`, `VisionFinding`, `DuplicateFinding`, `AuthenticityFinding`, `AuthenticitySignal`, `ReviewAiAnalysisSchema`)
  - [x] Modular vision provider abstraction (`apps/api/src/services/ai/providers/`) with Mock, OpenAI GPT-4o-mini, and Gemini 1.5 Flash
  - [x] Strict physical still-photo limitation notice: non-physical electrical defects (outage, flickering) return `NOT_VISUALLY_VERIFIABLE` with explicit explanation
  - [x] Dedicated authenticity provider abstraction with Mock and Sightengine official `genai` API integration
  - [x] Exact SHA-256 byte-level duplicate detection and 64-bit perceptual dHash similarity matching within configurable spatial radius (default 250m)
  - [x] Transparent multi-signal authenticity heuristic index aggregating 6 independent signals without false claims of mathematical forgery proof
  - [x] Durable PostgreSQL job queue with `FOR UPDATE SKIP LOCKED` concurrency protection, exponential backoff, retry limits, and standalone worker script (`npm run worker:ai`)
  - [x] Secure API endpoints for resident advisory retrieval, administrative telemetry, rate-limited retries, and human review persistence
  - [x] Frontend UI integration: Resident plain-language advisory explanation card and Administrator 4-area verification console with decision submission panel
  - [x] Comprehensive automated test suite: 22 Phase 5 tests in `apps/api/test/ai.test.ts` (100% passing; 88/88 total API tests passing)
  - [x] Dataset, Model Validation & Evaluation Strategy specification in `docs/ai-validation.md`

- [x] **Phase 6: Final Verification, PWA Reliability and VTU Submission**
  - [x] Comprehensive baseline audit across database, test suites, builds, and migrations
  - [x] Full end-to-end functional verification across resident & admin lifecycle (Steps 1–23)
  - [x] PWA manifest validation (192x192, 512x512, apple-touch-icon, standalone display)
  - [x] PWA service worker v2 precaching & strict network-only offline boundary for sensitive APIs
  - [x] PWA offline mode alert banner & safe mutation blocking
  - [x] Desktop navigation header added for responsive accessibility across large viewports
  - [x] Vite Rollup manual chunking optimization (vendor-react, vendor-leaflet, vendor-icons < 185 kB)
  - [x] Security audit & findings matrix documented in `docs/security.md` (PostgreSQL trust auth documented)
  - [x] Cross-browser Playwright verification on Chromium and Microsoft Edge (Firefox & WebKit labeled NOT RUN)
  - [x] Responsive layout verification across Desktop (1440x900), Laptop (1280x800), and Mobile (390x844)
  - [x] 91 automated tests passing across workspaces (88 API integration + 3 shared schemas; 0 failures)
  - [x] VTU Final Project Report: `docs/vtu/final_project_report.md` (all 35 sections complete)
  - [x] VTU Final Presentation Slides: `docs/vtu/final_presentation.md` (20 slides with speaker notes)
  - [x] VTU Viva Voce Examination Guide: `docs/vtu/viva_questions.md` (12 comprehensive Q&As)
  - [x] VTU Demonstration Script: `docs/vtu/demo_script.md` (step-by-step viva presentation guide)
  - [x] VTU Community Field Survey Analysis Template: `docs/vtu/field_survey_analysis_template.md`
  - [x] VTU Final Verification Report: `docs/vtu/final_verification_report.md`
  - [x] PowerPoint Presentation File: `docs/vtu/Streetlight_Care_VTU_Presentation.pptx` (20 slides, 4 MB)


