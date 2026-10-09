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

### 4. Running the Development Servers
```bash
# Start both API and Web concurrently:
npm run dev

# Or start independently:
npm run dev:api    # Starts Express API at http://localhost:5000
npm run dev:web    # Starts Vite React App at http://localhost:5173
```

### 5. Running Tests
```bash
# Run unit and integration tests (57 tests across auth, evidence & reporting):
npm test

# Run Phase 3 end-to-end browser verification (Playwright):
node scripts/verify_phase3.mjs
```

---

## 📋 Phase 3: Fault Reporting & Resident Tracking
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

## 🛡️ Security Highlights
- Strict file validation via binary magic numbers (JPEG/PNG/WebP) and dimension bounds.
- Uploads are hashed with SHA-256 and stored with random UUID filenames in private disk storage.
- Files reside strictly in private storage and are served only through authenticated routes.
- Cross-resident evidence and report isolation: 403 Forbidden strictly enforced for unauthorized residents.
- Zero-trust architecture for client-provided metadata, MIME types, and roles.
- State machine rules prevent arbitrary or illegal status jumps.

---

## 👥 Roles
- **Resident**: PWA access, device camera capture, GPS accuracy tracking, fault reporting, unique report code receipts, personal report directory, and live status timeline.
- **Administrator**: Secure login, report triage queue, state transition controls with mandatory inspection remarks, and audit trail generation.


