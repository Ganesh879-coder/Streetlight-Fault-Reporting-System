# Streetlight Care — Agent Guidelines & Architecture Rules

## Project Identity
- **Project**: Streetlight Care — AI-Assisted Streetlight Fault Reporting and Monitoring System for Macche, Belagavi
- **Scope**: VTU Community Project for CSE
- **Motto**: Report. Verify. Repair.
- **Roles**: Resident, Administrator

---

## Architecture Boundaries
1. **Monorepo Layout**:
   - `apps/web`: React + Vite + TypeScript + PWA + Leaflet (Mobile-first civic UI)
   - `apps/api`: Node.js + Express + TypeScript + PostgreSQL
   - `packages/shared`: Shared types, Zod schemas, constants, API contracts
   - `storage/private`: Private disk storage for authenticated image access only
   - `docs/`: Technical specification and documentation

2. **Security Principles**:
   - Never trust client-sent filenames, client-sent MIME types, client roles, or client status changes.
   - Images must be validated by inspecting file signatures (magic numbers) and hashed with SHA-256.
   - Uploaded files are strictly stored in `storage/private/` with server-generated UUID names. They are NEVER directly mounted or served as public static assets.
   - Admin authorization must be strictly enforced on administrative routes.
   - All state transitions create an immutable record in `status_history`.

3. **AI Pipeline Principles**:
   - Hybrid AI pipeline for Streetlight Detection, Fault Classification, Severity Scoring, Duplicate Detection, and Authenticity Risk.
   - The authenticity pipeline provides a multi-factor **risk assessment score** (composed of camera metadata, EXIF, capture flow, GPS distance check, image perceptual/SHA hash, and anomaly signals).
   - Never make unsupported claims that AI can prove an image is real or fake.
   - The human administrator is always the final verification authority.

4. **Code Quality & Phased Delivery**:
   - Do not create fake or dummy mockups that lack functional backing.
   - Follow phase-by-phase execution with thorough automated and browser verification.
   - Write clear and consistent TypeScript types. Use Zod for validation at boundaries.
