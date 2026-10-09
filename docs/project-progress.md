# Streetlight Care — Project Progress & Milestone Tracker

## Status Overview
- **Project**: Streetlight Care — AI-Assisted Streetlight Fault Reporting and Monitoring System for Macche, Belagavi
- **Current Milestone**: Phase 2 (Camera, GPS & Secure Image Evidence) — COMPLETED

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

- [ ] **Phase 3: Fault Reporting & Tracking Workflow**
  - [ ] Resident report submission form
  - [ ] Report lifecycle state machine
  - [ ] Resident report history & detail views with status badges
  - [ ] Report timeline & status tracking

- [ ] **Phase 4: Admin Management Dashboard & Interactive Map**
  - [ ] Admin metrics & analytics dashboard
  - [ ] Interactive Leaflet map with fault pins in Macche
  - [ ] Search, filter, and triage system
  - [ ] Status updates with mandatory remarks & history logging
  - [ ] Before/after repair evidence recording

- [ ] **Phase 5: Hybrid AI Analysis & Authenticity Risk Pipeline**
  - [ ] Streetlight presence & fault categorization engine
  - [ ] Duplicate report & image detection
  - [ ] Multi-signal authenticity & suspicion scoring
  - [ ] Plain-language explanations for residents & telemetry for admins

- [ ] **Phase 6: End-to-End Verification & Production Readiness**
  - [ ] Comprehensive test suite
  - [ ] PWA offline capability & service worker caching
  - [ ] Final polishing & VTU project documentation
