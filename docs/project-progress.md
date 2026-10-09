# Streetlight Care — Project Progress & Milestone Tracker

## Status Overview
- **Project**: Streetlight Care — AI-Assisted Streetlight Fault Reporting and Monitoring System for Macche, Belagavi
- **Current Milestone**: Phase 0 (Foundation & Monorepo Initialization)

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

- [ ] **Phase 1: Authentication & User Management**
  - [ ] JWT authentication with bcrypt password hashing
  - [ ] Resident registration & login
  - [ ] Admin secure credentials & RBAC authorization
  - [ ] Client auth state & protected routes

- [ ] **Phase 2: Camera, GPS & Evidence Capture Engine**
  - [ ] Device rear-camera viewfinder & capture with fallback
  - [ ] GPS coordinate reading with accuracy meter
  - [ ] Geofence verification for Macche, Belagavi
  - [ ] Secure image processing (magic numbers, SHA-256, private storage)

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
