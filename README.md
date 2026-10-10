# Streetlight Care
### AI-Assisted Streetlight Fault Reporting and Monitoring System for Macche, Belagavi
**VTU Community Project for CSE**

> *Report. Verify. Repair.*

---

## 💡 About The Project
**Streetlight Care** is a civic technology platform that empowers the residents of **Macche, Belagavi** to report faulty streetlights using their smartphones with live camera capture and accurate GPS coordinates. Municipal administrators receive an intelligent dashboard featuring automated AI triage, duplicate detection, and multi-signal authenticity risk scoring to expedite field repairs.

---

## 🏗️ Monorepo Structure
```
streetlight-fault-system/
├── apps/
│   ├── api/             # Node.js + Express + TypeScript + PostgreSQL REST API
│   └── web/             # React 18 + Vite + TypeScript Mobile-First PWA
├── packages/
│   └── shared/          # Shared types, Zod schemas, status enums & utilities
├── storage/
│   └── private/         # Secure private storage for uploaded images
├── docs/                # Architecture, database, security, and AI specifications
├── docker-compose.yml   # PostgreSQL container orchestration
└── AGENTS.md            # Project rules & engineering guidelines
```

---

## 🚀 Quick Start

### 1. Prerequisites
- **Node.js**: v20 or v24
- **npm**: v10+
- **Docker** (optional for containerized PostgreSQL)

### 2. Installation
```bash
# Clone the repository
git clone <repo-url>
cd streetlight-fault-system

# Install dependencies across all monorepo packages
npm install
```

### 3. Environment Setup & Database Initialization
```bash
cp .env.example .env

# Apply database migrations to PostgreSQL
npm run db:migrate

# Provision development administrator (requires ADMIN_EMAIL and ADMIN_PASSWORD in .env)
npm run seed:admin
```

### 4. Running the Development Servers & AI Worker
```bash
# Start both API and Web concurrently:
npm run dev

# Or start components independently:
npm run dev:api    # Starts Express API at http://localhost:5000
npm run dev:web    # Starts Vite React App at http://localhost:5173
npm run worker:ai  # Starts standalone background AI job processor
```

### 5. Running Tests
```bash
# Run unit and integration tests (88 tests passing across auth, evidence, reporting & AI):
npm test

# Run Phase 5 end-to-end browser verification (Playwright):
node scripts/verify_phase5.mjs
```

---

## 🤖 Phase 5: Hybrid AI Fault Detection & Authenticity Risk
- **Configurable Multimodal Vision**: Provider abstraction (`IVisionProvider`) supporting OpenAI GPT-4o-mini, Google Gemini 1.5 Flash Vision, and deterministic local mock.
- **Physical Still-Photo Limitation**: Accurately flags non-physical electrical defects (outage, flickering) as `NOT_VISUALLY_VERIFIABLE` with clear advisory notices.
- **Dedicated Synthetic Detector**: Official Sightengine `genai` API integration with provisional risk thresholds.
- **Exact & Perceptual Duplicate Detection**: Server-computed SHA-256 binary hash matching + 64-bit dHash perceptual hash matching within a 250m spatial radius.
- **Multi-Signal Authenticity Assessment**: 6-signal transparent heuristic composite risk index (detector score, duplicate matches, temporal capture delta, Macche geofence feasibility, photographic dimensions).
- **Durable Asynchronous Job Processing**: PostgreSQL `ai_jobs` queue with `FOR UPDATE SKIP LOCKED` concurrency protection, retries, and standalone worker.
- **Citizen Advisory UI vs. Admin Telemetry Console**: Plain-language advisory explanations for residents; 4-area telemetry console with immutable human review decision form for administrators.

---

## 📊 Phase 4: Admin Management Dashboard & Interactive Map
- **Fault Categories**: Comprehensive defect options (`OUTAGE`, `FLICKERING`, `BROKEN_FIXTURE`, `DAY_BURNING`, `EXPOSED_WIRING`, `POLE_DAMAGE`, `OTHER`).
- **Transactional Evidence Attachment**: Atomically links pre-staged camera & GPS evidence to PostgreSQL report records with row locking (`FOR UPDATE`) and single-use constraints.
- **Unique Report Codes**: Collision-free, human-readable codes (`SLC-2026-XXXXXX`) generated via PostgreSQL sequence `report_code_seq`.
- **Resident Tracking Directory**: Mobile-first "My Reports" view with status pills, relative timestamps, and active/resolved filter tabs.
- **Immutable Status Timeline**: Chronological tracking showing submission, administrative verification, and repair notes with actor attribution.
- **Administrative Triage Queue**: Role-protected endpoint (`GET /api/v1/admin/reports`) and status transition API (`PATCH /api/v1/admin/reports/:id/status`) enforcing strict state machine transitions with mandatory remarks.

---

## 📷 Phase 2: Camera, GPS & Secure Evidence Capture
- **Live Viewfinder**: WebRTC `getUserMedia()` preferring rear camera (`facingMode: { ideal: "environment" }`) with target reticle and shutter control.
- **Hardware Fallback**: Accessible file input fallback for desktop browsers, missing camera devices, or denied permissions.
- **GPS Telemetry**: High-accuracy Geolocation API with accuracy gauge (±m), capture timestamp, and imprecise fix warning (>40m).
- **Macche Geofence**: Haversine distance computation against study area (15.8617° N, 74.4578° E). Displays geofence warning without blocking submission.
- **Secure Staging**: Private vault persistence (`storage/private/`) with random UUIDs, SHA-256 digest computation, and strictly authenticated image streaming (`GET /api/v1/evidence/:id/image`).

---

## 📱 Phase 6: PWA Reliability, Final Verification & VTU Submission
- **Progressive Web App Compliance**: W3C `manifest.webmanifest` (192x192 & 512x512 PNG + SVG icons, standalone display mode, portrait orientation).
- **Service Worker Precaching (`v2`)**: Automated static app-shell precaching with versioned cache cleanup (`sw.js`).
- **Strict Offline Boundary**: All `/api/` endpoints, user sessions, reports, and mutation requests are strictly network-only. The UI displays an amber alert banner in offline mode and blocks submissions safely without issuing false receipts.
- **Rollup Chunk Optimization**: Manual chunking (`vendor-react`, `vendor-leaflet`, `vendor-icons`) ensuring all initial bundles remain < 185 kB.
- **Cross-Browser Verification**: E2E tested via Playwright across Chromium and Microsoft Edge channels on Desktop (1440x900) and Mobile (390x844).
- **91 Automated Tests Passing**: 88 API integration tests + 3 shared validation tests with 0 failures.
- **VTU Submission Suite (`docs/vtu/`)**:
  - `docs/vtu/final_project_report.md`: 35-section formal VTU CSE project report.
  - `docs/vtu/final_presentation.md`: 20-slide presentation deck with speaker notes.
  - `docs/vtu/Streetlight_Care_VTU_Presentation.pptx`: PowerPoint slide deck (20 slides, embedded screenshots, 4 MB).
  - `docs/vtu/viva_questions.md`: 12 comprehensive viva voce defense questions & answers.
  - `docs/vtu/demo_script.md`: Step-by-step 10-minute live demonstration script.
  - `docs/vtu/field_survey_analysis_template.md`: Community survey methodology & data ledger.
  - `docs/vtu/final_verification_report.md`: QA matrix and sign-off report.

---

## 🛡️ Security Highlights
- Strict file validation via binary magic numbers (JPEG/PNG/WebP) and dimension bounds.
- Uploads are hashed with SHA-256 and stored with random UUID filenames in private disk storage.
- Files reside strictly in private storage and are served only through authenticated routes.
- Cross-resident evidence and report isolation: 403 Forbidden strictly enforced for unauthorized residents.
- Zero-trust architecture for client-provided metadata, MIME types, and roles.
- State machine rules prevent arbitrary or illegal status jumps.
- PostgreSQL production hardening requirements documented in `docs/security.md`.

---

## 👥 Roles
- **Resident**: PWA access, device camera capture, GPS accuracy tracking, fault reporting, unique report code receipts, personal report directory, and live status timeline.
- **Administrator**: Secure login, report triage queue, state transition controls with mandatory inspection remarks, and audit trail generation.



