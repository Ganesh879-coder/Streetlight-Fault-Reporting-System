# Phase 4 Technical Specification: Municipal Administrator Dashboard & Field Maintenance Management

## 1. Overview
Phase 4 expands **Streetlight Care — Belagavi City** from a resident reporting portal into a full municipal administration and field maintenance orchestration system. It provides municipal administrators with real-time visibility into civic streetlight infrastructure across Belagavi City (including pilot focus areas such as Macche, Tilakwadi, Shahapur, and City Center), hybrid AI triage capabilities, work order delegation, field technician tracking, and an immutable security audit trail.

---

## 2. Architecture & Data Flow

```
[Resident Portal]
       │
       ▼ (Complaint Submission + Photo Evidence)
[AI Verification Pipeline] ──► [Admin Triage Queue]
                                       │
                      ┌────────────────┴────────────────┐
                      ▼                                 ▼
             [Approve / Prioritize]            [Reject / Duplicate]
                      │
                      ▼
          [Assign Work Order]
                      │
                      ▼
         [Field Workforce (Linemen)]
                      │
                      ▼
           [Resolution & Audit Log]
```

### Components
1. **Administrative Layout (`apps/web/src/components/admin/AdminLayout.tsx`)**:
   - Modern, collapsible sidebar navigation with 10 administrative modules.
   - Live session indicator and role authorization guard (`requireRole([UserRole.ADMIN])`).
2. **Operations Center & Real-time Metrics (`AdminOverviewTab.tsx`)**:
   - Live KPI stat cards (Total Complaints, Pending Triage, Active Work Orders, Resolved, Citywide Streetlights, Registered Residents).
   - Dynamic 14-day fault reporting trends.
   - Locality density distribution across Belagavi.
3. **Complaints Management Queue (`AdminComplaintsTab.tsx`)**:
   - Real-time search by keyword, tracking code, address, or reporter.
   - Multi-status filter tabs (`ALL`, `SUBMITTED`, `PENDING_VERIFICATION`, `IN_PROGRESS`, `RESOLVED`, `REJECTED`).
   - Secure CSV export with formula injection sanitization.
4. **AI Verification & Authenticity Triage (`AdminAiVerificationTab.tsx`)**:
   - Authentic vs. flagged complaint review.
   - Image authenticity indicator (EXIF, capture flow, GPS distance check, image perceptual hash).
   - Human administrator verification actions: Approve for maintenance, Flag as Duplicate, Reject, or Request More Info.
5. **Field Maintenance Management (`AdminMaintenanceTab.tsx`)**:
   - Field workforce roster: Linemen and electrical wiremen covering Belagavi municipal zones.
   - Technician registration modal (Full Name, Phone, Email, Specialization, Assigned Zone).
   - Maintenance Work Order issuance linking complaints to designated technicians, setting priority (`LOW`, `MEDIUM`, `HIGH`, `EMERGENCY`), target dates, and instructions.
6. **Physical Streetlight Asset Inventory (`AdminStreetlightsTab.tsx`)**:
   - 19 physical streetlight assets seeded for Belagavi City pilot.
   - Status indicators (`OPERATIONAL`, `FAULT_REPORTED`, `IN_MAINTENANCE`, `REPAIRED`).
   - Coordinate tracking and inspection timestamps.
7. **Citizen Management (`AdminResidentsTab.tsx`)**:
   - Directory of registered residents, complaint counts, and active status toggling.
8. **Comprehensive Analytics (`AdminAnalyticsTab.tsx`)**:
   - Locality breakdowns, fault category distribution, and average resolution times.
   - One-click CSV report export.
9. **Security Audit Log Trail (`AdminAuditLogsTab.tsx`)**:
   - Immutable audit logging for all administrative actions (`STATUS_UPDATE`, `ASSIGN_WORK_ORDER`, `RESOLVE_COMPLAINT`, `TOGGLE_USER_STATUS`).

---

## 3. Database Schema Updates (Migration 009)

Migration file: `apps/api/src/database/migrations/009_admin_maintenance.sql`
- **`technicians` table**:
  - `id`: UUID (Primary Key)
  - `full_name`: VARCHAR(255)
  - `phone`: VARCHAR(30)
  - `email`: VARCHAR(255) UNIQUE
  - `specialization`: VARCHAR(100) (`HIGH_MAST_LED`, `ELECTRICAL_LINE`, `POLE_STRUCTURAL`, etc.)
  - `assigned_zone`: VARCHAR(100) (e.g., "Macche & Industrial Zone")
  - `is_available`: BOOLEAN DEFAULT TRUE
  - `created_at` / `updated_at`: TIMESTAMPTZ
- **`work_orders` table**:
  - `id`: UUID (Primary Key)
  - `work_order_code`: VARCHAR(50) UNIQUE (e.g., `WO-2026-00001`)
  - `report_id`: UUID REFERENCES reports(id)
  - `technician_id`: UUID REFERENCES technicians(id)
  - `assigned_by`: UUID REFERENCES users(id)
  - `priority`: VARCHAR(30) (`LOW`, `MEDIUM`, `HIGH`, `EMERGENCY`)
  - `status`: VARCHAR(50) (`ASSIGNED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`)
  - `instructions`: TEXT
  - `target_date`: TIMESTAMPTZ
- **`audit_logs` table**:
  - Aligned with schema: `id`, `user_id`, `action`, `entity_type`, `entity_id`, `details`, `ip_address`, `created_at`.
- **`streetlights` table extensions**:
  - `landmark`, `coordinate_source`, `is_verified_asset`, `is_archived`, `installation_date`, `last_inspected_at`.

---

## 4. API Specification

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/v1/admin/stats` | Admin | Real-time KPI counts and operational breakdown |
| GET | `/api/v1/admin/analytics/comprehensive` | Admin | Aggregate metrics, fault distributions, locality density |
| GET | `/api/v1/admin/reports` | Admin | List and search complaints with multi-status filters |
| PATCH | `/api/v1/admin/reports/:id/status` | Admin | Permitted state transition (`SUBMITTED` -> `PENDING_VERIFICATION` -> `IN_PROGRESS` -> `RESOLVED`) |
| POST | `/api/v1/admin/reports/:id/resolution` | Admin | Resolve complaint with optional repair photo evidence |
| GET | `/api/v1/admin/technicians` | Admin | List maintenance workforce roster |
| POST | `/api/v1/admin/technicians` | Admin | Register new field technician |
| GET | `/api/v1/admin/work-orders` | Admin | List all active and past work orders |
| POST | `/api/v1/admin/work-orders/assign` | Admin | Assign technician to verified complaint and create work order |
| GET | `/api/v1/admin/residents` | Admin | Directory of registered residents with complaint counts |
| PATCH | `/api/v1/admin/residents/:id/status` | Admin | Toggle resident account active state |
| GET | `/api/v1/admin/audit-logs` | Admin | Paginated security audit trail with action filtering |

---

## 5. Security & Isolation Controls
- **Role Enforcement**: Every administrative endpoint enforces `requireAuth` followed by `requireRole([UserRole.ADMIN])`. Any unauthenticated request returns HTTP 401; any resident request returns HTTP 403 Forbidden.
- **CSRF Protection**: All state-modifying requests (`POST`, `PATCH`, `PUT`, `DELETE`) require `validateOriginCsrf` header validation.
- **CSV Formula Injection Sanitization**: All CSV export functions strip leading `=`, `+`, `-`, or `@` characters to prevent spreadsheet code execution.
- **Immutable Status History**: Every status transition generates an immutable record in `status_history`.

---

## 6. Demonstration Data Disclaimer
- **Pilot Streetlight Assets**: The 19 streetlight records seeded in the database represent synthetic pilot survey data in Belagavi City (concentrated in Macche, Tilakwadi, Shahapur, Camp, Vadgaon, Nehru Nagar, Udyambag, Peeranwadi, and Hindwadi). They are explicitly labeled with `coordinate_source: 'SYNTHETIC_PILOT_SURVEY'` and `is_verified_asset: false` pending formal municipal asset tagging.
- **Pilot Maintenance Technicians**: The 4 seeded technician records (`@demo.belagavi.local`, tagged `(Synthetic Demo)`) represent synthetic demonstration data only and do not imply official HESCOM or City Corporation Belagavi employment or integration.
- **AI Vision Model**: In the development environment, image authenticity and fault classification use the local mock AI provider. All authenticity scores represent heuristic assessments and never claim mathematical certainty.

---

## 7. Phase 4 Scope Classification
- **Completed**:
  - Collapsible Admin Dashboard Layout (`AdminLayout.tsx`) with 10 navigation sections.
  - Real-time KPI metrics, 14-day trend tracking, category breakdown, and locality analytics (`AdminOverviewTab.tsx`, `AdminAnalyticsTab.tsx`).
  - Complaints Management Queue with search, multi-status/category filters, status transitions, and CSV formula-injection sanitization (`AdminComplaintsTab.tsx`).
  - AI Verification & Authenticity Triage Queue with human review actions (`AdminAiVerificationTab.tsx`).
  - Technician registration, Field Maintenance Roster, and atomic Work Order Assignment with PostgreSQL row-level locking (`FOR UPDATE`) preventing duplicate and concurrent active work orders (`AdminMaintenanceTab.tsx`, `maintenanceService.ts`).
  - Read-only Streetlight Asset Inventory viewer (`AdminStreetlightsTab.tsx`), Resident Citizen Management & status toggling (`AdminResidentsTab.tsx`), and Security Audit Log trail (`AdminAuditLogsTab.tsx`).
  - One-click Windows batch startup/shutdown/status tooling (`START-STREETLIGHT-CARE.bat`, `STOP-STREETLIGHT-CARE.bat`, `CHECK-SYSTEM-STATUS.bat`) and isolated test database execution (`streetlight_care_test`).
- **Partially Implemented**:
  - **Repair Verification**: Report-level resolution with optional repair photo evidence is implemented via `POST /api/v1/admin/reports/:id/resolution`; dedicated work-order-level completion/repair verification UI in `AdminMaintenanceTab.tsx` is not separately exposed.
  - **Notifications**: Real-time in-app resident notifications are delivered for complaint submission, status transitions, and work order assignment (`notifications` table); external SMS/email gateway notifications are not enabled.
- **Deferred**:
  - Interactive Streetlight Inventory editing/archiving UI (`AdminStreetlightsTab.tsx` is currently a read-only filterable view).
  - Bulk CSV inventory import for municipal pole lists.
  - Work order technician reassignment workflow after initial assignment.
