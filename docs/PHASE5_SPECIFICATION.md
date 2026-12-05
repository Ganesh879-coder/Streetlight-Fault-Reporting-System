# Streetlight Care — Phase 5 Technical & Audit Specification
**Phase:** Phase 5 — Maintenance Technician Portal, Repair Approval Gate & Municipal Streetlight Inventory Management
**Project:** Streetlight Care (`C:\streetlight-fault-system`)
**Development Branch:** `feat/phase5-technician-portal`
**Base Master Commit:** `f94dd9d09aa06d37c03a85c87a829801badc0d98`
**Service Area:** Macche & Belagavi City, Karnataka

---

## 1. Completed Functionality
1. **Technician Authentication & Role Governance:** Admin-controlled technician portal credential provisioning (`TECHNICIAN` role), account suspension/reactivation, and active-session enforcement. Public registration strictly creates `RESIDENT` accounts only.
2. **Mobile-First Field Technician Portal (`apps/web/src/pages/TechnicianDashboard.tsx`):**
   - Personal KPI cards (`Total Assigned`, `New Assignments`, `In Progress`, `Awaiting Admin Review`, `Approved & Completed`).
   - Priority (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), status, and search filters.
   - Interactive Leaflet Field Map (`#technician-field-map`) and OpenStreetMap navigation links.
   - Full field execution panel: accept assignment, start repair (optional Before photo), update progress, report delays (mandatory reason + ETA), 6-point electrical safety checklist, required After photo upload, and completion submission.
3. **Administrator Repair Verification Gate (`AdminMaintenanceTab.tsx`):**
   - Separate verification review modal displaying Initial Complaint, Before-Repair, and After-Repair Proof photos side by side, 6-point checklist status, completion notes, and immutable timeline.
   - Supports **Approve & Resolve** or **Return for Rework**, plus mid-lifecycle **Reassign Technician** with mandatory reason.
4. **Stage F Municipal Streetlight Inventory Management (`AdminStreetlightsTab.tsx`):**
   - Add Pole, Edit Pole, Field Verification toggle, Archive/Restore toggle (safely blocked if active complaints remain open), coordinate provenance tracking, and validated Bulk CSV Import.

---

## 2. Database Migration (`011_phase5_technician_portal.sql`)
Verified both on a fresh isolated database (`001–011`) and as an upgrade over a restored Phase 4 database (`010 -> 011` preserving all existing records and constraints):
1. **Role Constraint (`users_role_check`):** Extended to `('RESIDENT', 'ADMIN', 'TECHNICIAN')`.
2. **Technician Extensions (`technicians`):** Added `user_id` (`UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL`), `qualification`, and `safety_certified`.
3. **Work Order Extensions (`work_orders`):** Extended status check constraint to `('ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'DELAYED', 'AWAITING_VERIFICATION', 'COMPLETED', 'RETURNED', 'CANCELLED')`, plus `accepted_at`, `before_evidence_id`, `delay_reason`, `estimated_completion_at`, `checklist` (`JSONB`), `admin_review_notes`, `reviewed_by`, and `reviewed_at`.
4. **Immutable Field History (`work_order_updates`):** Records `work_order_id`, `actor_id`, `action_type`, `previous_status`, `new_status`, `notes`, `delay_reason`, `checklist`, and `created_at`.

---

## 3. API Endpoints & Role Permissions

### Role Permission Matrix
| Capability | Resident | Technician | Administrator |
| :--- | :---: | :---: | :---: |
| Public Registration (`POST /api/v1/auth/register`) | Creates `RESIDENT` only | Blocked | N/A |
| Submit Complaint & Own Reports | Yes | Blocked (`403`) | View all |
| Provision / Suspend Technician Logins | `403` | `403` | Yes |
| Access `/api/v1/technician/*` | `403` | Assigned work orders only (`403` otherwise) | `403` (Admin uses `/admin/work-orders/*`) |
| View Private Evidence (`/api/v1/evidence/:id*`) | Own reports only | Currently assigned reports/work orders only (`403` after reassignment) | All evidence |
| Approve / Return Work Order Completion | `403` | `403` (cannot self-approve) | Yes |
| Create / Edit / Archive / Bulk-Import Poles | `403` | `403` | Yes |

### Technician Endpoints (`/api/v1/technician/*`)
All routes enforce `requireAuth`, `requireRole([UserRole.TECHNICIAN])`, `validateOriginCsrf` (mutations), and `technicians.user_id = req.user.id`:
- `GET /api/v1/technician/stats`
- `GET /api/v1/technician/work-orders`
- `GET /api/v1/technician/work-orders/:id`
- `POST /api/v1/technician/work-orders/:id/accept`
- `POST /api/v1/technician/work-orders/:id/start`
- `POST /api/v1/technician/work-orders/:id/progress`
- `POST /api/v1/technician/work-orders/:id/complete`

### Admin Maintenance & Streetlight Inventory Extensions
- `POST /api/v1/admin/technicians/:id/account` — Provision or update `TECHNICIAN` credentials
- `PATCH /api/v1/admin/technicians/:id` — Toggle `isAvailable`, `isActive` (blocks suspended logins & existing cookies immediately), or `safetyCertified`
- `GET /api/v1/admin/work-orders/:id` — Full work order review payload with private evidence URLs & timeline
- `POST /api/v1/admin/work-orders/:id/review` — `APPROVE` or `RETURN` repair
- `POST /api/v1/admin/work-orders/:id/reassign` — Transfer active work order to another safety-certified technician
- `GET /api/v1/streetlights/admin/all?includeArchived=true|false`
- `POST /api/v1/streetlights`, `PATCH /api/v1/streetlights/:id`, `POST /api/v1/streetlights/bulk-import`

---

## 4. Work Order Lifecycle & Repair Approval Requirements
`ASSIGNED` → `ACCEPTED` → `IN_PROGRESS` (or `DELAYED`) → `AWAITING_VERIFICATION` → `COMPLETED` (via Admin `APPROVE`) or `RETURNED` (via Admin `RETURN` → technician resubmits → `AWAITING_VERIFICATION`).

- **Completion Requirements:** Valid 6-point safety checklist (`safetyIsolationChecked` and `postRepairTestPassed` mandatory), technician-owned/non-conflicting `afterEvidenceId`, and completion notes (min 5 chars).
- **Duplicate Completion Prevention:** Row locking (`SELECT ... FOR UPDATE`) and state transition validation prevent concurrent or duplicate completion submissions (`400 INVALID_TRANSITION`).
- **Legacy Bypass Prevention:** `PATCH /api/v1/admin/reports/:id/status` (`RESOLVED`), `POST /api/v1/admin/reports/:id/resolution`, and `PATCH /api/v1/streetlights/:id/status` (`SOLVED`) reject resolution (`409 WORK_ORDER_APPROVAL_REQUIRED`) whenever a linked complaint has an active non-completed/non-cancelled work order.
- **Streetlight Operational Safety Check:** On `APPROVE`, the linked pole updates `verified_operational_status = 'WORKING'` **only if** `confirmStreetlightWorking === true` **and** zero other active complaints remain on that pole.

---

## 5. Notification & Synchronization Behavior
In-app notifications are persisted transactionally/post-commit in PostgreSQL (`notifications` table) across all lifecycle transitions:
- **New Assignment:** Resident (`IN_PROGRESS`) & Technician (`WORK_ORDER_ASSIGNED`).
- **Reassignment:** New Technician (`WORK_ORDER_ASSIGNED`) & previous Technician (`SYSTEM`).
- **Acceptance:** Administrators (`WORK_ORDER_ACCEPTED`).
- **Repair Started:** Resident & Administrators (`IN_PROGRESS` — `On-Site Repair Started` / `Repair Started`).
- **Delay Reported:** Resident & Administrators (`WORK_ORDER_DELAYED`).
- **Completion Submitted:** Administrators (`REPAIR_SUBMITTED`).
- **Repair Returned:** Technician (`REPAIR_RETURNED`).
- **Repair Approved & Complaint Resolved:** Technician (`REPAIR_APPROVED`) & Resident (`RESOLVED`).

**Synchronization Architecture:** Updates are synchronized via **client polling** (30-second interval in `Header.tsx` for unread notification counts and 20-second interval in `TechnicianDashboard.tsx` for work order updates). WebSockets and Server-Sent Events (SSE) are not used in Phase 5; therefore, updates appear within the polling interval or upon manual refresh/navigation.

---

## 6. Offline Draft Security & Limitations
- Technician form drafts are cached locally under `localStorage` keys scoped strictly as `sc_tech_draft_${user.id}_${workOrder.id}`.
- **Stored Content:** Text fields (`progressNote`, `delayReason`, `isDelayed`, `completionNotes`) and 6-point boolean `checklist` checkboxes only. Evidence IDs, auth tokens, passwords, and personal data are **never** stored.
- **Cleanup & Isolation:** Logging out removes all `sc_tech_draft_*` entries (`AuthContext.tsx`). Loading a closed, cancelled, or inaccessible (`403` after reassignment) work order immediately removes its local draft.
- **Limitation:** This feature provides **local draft persistence only** (not automatic background offline sync or queued photo uploads). Technicians must regain connectivity to upload photographic evidence and submit state transitions against full server-side validation.

---

## 7. Streetlight Inventory Management
- **Seeded Baseline Preservation:** All 19 demonstration Belagavi poles retain `SYNTHETIC_PILOT_SURVEY` provenance labels, and all 4 synthetic technicians remain labeled as demonstration accounts (`Pilot Demonstration Data`, `@demo.belagavi.local`).
- **Validation & Integrity:** Belagavi latitude (`15.70–16.10`) and longitude (`74.30–74.70`) bounds enforced via Zod; duplicate pole IDs rejected (`409`); archiving a pole with open active complaints is blocked (`409 ACTIVE_COMPLAINTS_EXIST`); archived poles are hidden from public map and nearest-pole matching (`COALESCE(is_archived, FALSE) = FALSE`) while preserving historical complaint links (`reports.streetlight_id`).

---

## 8. Security & Verification Summary

### Verified Test Results (Isolated Databases & Storage)
| Suite | Isolation Environment | Passed | Failed | Skipped |
| :--- | :--- | :---: | :---: | :---: |
| `@streetlight-care/shared` (`test/shared.test.ts`) | Unit / Zod & Geo | **8** | **0** | **0** |
| Backend Suite (`scripts/run_all_backend_tests.ps1`, 10 suites including `technicianPortal.test.ts`) | `streetlight_care_test` + `.tools/test_storage/private` | **105** | **0** | **0** |
| Playwright E2E Browser Suites (`scripts/run_all_browser_suites.ps1`, 6 suites including `test_phase5_technician.mjs`) | `streetlight_care_browser_test` + `.tools/browser_test_storage/private` | **52** | **0** | **0** |
| **Total Automated Verification Checks** | — | **165** | **0** | **0** |
| Monorepo Production Builds (`shared`, `api`, `web` Vite) | `tsc` + `vite build` | **3 / 3 Passed** | **0** | — |

---

## 9. Backup & Recovery Verification (`.tools/backups/phase5_final/`)
- **Database Custom Dump:** `.tools/backups/phase5_final/streetlight_care_phase5_complete_20261204_235915.dump` (`75,903 bytes`, SHA-256: `502D1D573D70EFDCFC3C468F0955874B7EB70FB3B8F5C3D054E12B3DC9E30621`)
- **Private Evidence Archive:** `.tools/backups/phase5_final/private_evidence_phase5_20261204_235915.zip` (`429,769 bytes`, `1,964` files, SHA-256: `B6FCF4BB9BFA6EB066055B62FBF86322C987BBA775D788BBA2FB33B4586C9960`)
- **Restore & Integrity Verified:** Restored into isolated temporary DB `streetlight_care_p5_restore_check` with matching row counts (`30` users, `19` streetlights, `6` reports, `4` technicians, `2` work orders, `11` migrations) and `0` foreign-key orphans. Archive extracted into isolated temp directory with `0` hash mismatches.

**Recovery Commands:**
```powershell
# Database restore (to target DB, after createdb):
C:\streetlight-fault-system\.tools\pgsql\bin\pg_restore.exe -h 127.0.0.1 -p 5432 -U postgres -d streetlight_care --clean --if-exists --no-owner --no-privileges <dump_file>

# Private evidence restore:
Expand-Archive -Path <evidence_zip> -DestinationPath C:\streetlight-fault-system\storage\private -Force
```

---

## 10. Remaining Known Limitations
- **Polling Synchronization:** Notifications and technician queues refresh via HTTP polling (20s/30s) rather than WebSockets or SSE push.
- **Draft-Only Offline Support:** Forms cache notes/checklists offline in `localStorage`; full IndexedDB background photo sync is deferred to future work.
- **Admin UI Styling Consistency:** Phase 4 Admin console components retain un-Tailwind utility markup from prior baseline (`AdminDashboard.tsx`, tabs), which remains readable and functional while Technician Portal uses dedicated dark-theme rules in `index.css`.
- **AI Authenticity Telemetry:** Continues using `Standard Mock Telemetry Provider` labels with mandatory human administrator final decision.
