# VISVESVARAYA TECHNOLOGICAL UNIVERSITY
### Belagavi, Karnataka – 590018

---

# A PROJECT REPORT ON
## Streetlight Care: AI-Assisted Streetlight Fault Reporting and Monitoring System for Macche, Belagavi

*Submitted in partial fulfillment of the requirements for the award of the degree of*  
**BACHELOR OF ENGINEERING**  
*in*  
**COMPUTER SCIENCE AND ENGINEERING**

---

**Submitted by:**  
Project Team (CSE Batch 2025–2026)  

**Under the Guidance of:**  
Faculty Project Guide  
Department of Computer Science and Engineering  

**Department of Computer Science and Engineering**  
**Visvesvaraya Technological University, Belagavi**  
**Academic Year 2025–2026**

---

## 2. Abstract
Street lighting represents vital municipal infrastructure directly impacting road traffic safety, pedestrian security, and evening economic vitality. In semi-urban and industrial transition hubs such as Macche, Belagavi, streetlight outages are frequent, yet grievance redressal relies predominantly on unrecorded verbal complaints, paper-based registers, and informal calls to local corporators. This manual paradigm creates multi-week repair latencies, duplicate field dispatches, zero civic transparency, and "ghost repairs" where tickets are closed without physical remediation.

**Streetlight Care** is an AI-assisted, mobile-first civic reporting and infrastructure monitoring system engineered to solve these challenges. Developed as a VTU Community Project for CSE, the system provides:
1. A Progressive Web App (PWA) enabling residents to photograph damaged luminaires, automatically acquire device GPS coordinates, evaluate geofence proximity against Macche bounds, and submit verifiable reports in under 60 seconds.
2. A zero-trust evidence pipeline that verifies binary magic numbers, assigns server-generated UUIDs, computes SHA-256 digests, and stores images in private storage outside the public web root.
3. An asynchronous hybrid AI pipeline that executes visual fault classification (detecting broken fixtures, leaning poles, and exposed wiring), flags duplicate submissions within 250m using a 64-bit difference perceptual hash (dHash), and computes an explainable multi-signal authenticity risk index without blocking citizen submissions.
4. Crucially, the system enforces the scientific principle that still daytime photographs cannot verify nighttime electrical continuity, returning `NOT_VISUALLY_VERIFIABLE` for outage complaints and preserving human administrative authority for final decisions.
5. An interactive Leaflet GIS dashboard enabling ward engineers to visualize fault clusters, review AI findings, dispatch maintenance crews, and enforce mandatory before/after repair photographic verification before ticket resolution.

Extensive automated testing on PostgreSQL confirms 91 passing automated tests (88 API integration + 3 shared schemas; 0 failures), clean production compilation, verified PWA offline boundaries, and cross-browser rendering across Chromium and Microsoft Edge.

---

## 3. Keywords
Civic Technology, Streetlight Fault Monitoring, Progressive Web App (PWA), Computer Vision, Perceptual Hashing (dHash), Cryptographic Integrity, Geospatial Information Systems (GIS), Municipal Infrastructure, Belagavi City Corporation.

---

## 4. Introduction
Public street lighting is fundamental to urban livability and safety. In the semi-urban suburb of Macche, located on the Belagavi-Khanapur highway corridor, rapid industrial growth and commuter transit have placed heavy stress on municipal utility infrastructure. When streetlights fail due to electrical surges, weather-induced short circuits, vehicle collisions, or physical vandalism, lengthy stretches of road plunge into complete darkness. 

The consequences of unlit roads are severe: increased risk of two-wheeler accidents on unpaved shoulders, heightened danger of stray dog encounters, and acute safety barriers for female factory workers and students returning home after evening shifts. 

Despite the prevalence of smartphones among citizens, municipal grievance redressal in Macche has remained anchored in manual, analog workflows. Citizens must either travel to the local ward office or attempt to reach linemen through personal phone calls. Once received, complaints are logged in paper ledgers without unique tracking numbers, leaving residents entirely in the dark regarding ticket progress.

*Streetlight Care* bridges this divide by applying modern software engineering, computer vision, and cryptographic evidence security to community governance. Designed with a clear civic motto—**Report. Verify. Repair.**—the system empowers citizens as active civic monitors while equipping municipal engineers with automated triage tools to accelerate repairs.

---

## 5. Problem Statement
The municipal streetlight maintenance ecosystem in Macche, Belagavi suffers from three structural deficiencies:
1. **Reporting Friction & Information Asymmetry**: Residents lack an accessible, standardized digital mechanism to report broken streetlights. Identifying the responsible municipal authority (Belagavi City Corporation vs. Gram Panchayat vs. HESCOM electricity board) is confusing. Complaints lack exact geographic coordinates, leading to vague descriptions such as "near the banyan tree" that waste linemen travel time.
2. **Administrative Inefficiency & Duplicate Clutter**: In traditional systems, when a prominent streetlight fails, dozens of neighbors may call or visit the office independently. Without automated spatial or visual duplicate detection, municipal officers duplicate work orders or waste inspection trips on already-reported poles.
3. **Accountability Deficit & Ghost Resolutions**: Without photographic tracking or an immutable audit trail, maintenance contractors frequently declare work completed verbally without physical inspection or replacement. Ward administrators have no mechanism to audit whether the luminaire was genuinely replaced, leaving streets dark while ledgers show tickets as resolved.

---

## 6. Motivation
1. **Pedestrian & Commuter Safety**: Eliminating persistent blackouts along Macche industrial and residential roads reduces vehicular accidents and improves pedestrian security.
2. **Women's Mobility & Safety**: Adequate public lighting is recognized by urban planners as the single most critical environmental factor enabling women's independent mobility after dark.
3. **Civic Empowerment**: Providing citizens with a transparent, tracked digital service restores public faith in local governance.
4. **Academic Application of CSE Principles**: Applying database normalization, cryptographic hashing, asynchronous background processing, and explainable AI to solve a real-world community problem directly fulfilling VTU's community project mission.

---

## 7. Objectives
The project is structured around five primary technical objectives:
1. **Develop a Mobile-First PWA**: Build a lightweight, responsive web application supporting offline app-shell caching, hardware camera access, and device GPS geolocation.
2. **Engineer a Zero-Trust Evidence Pipeline**: Ensure all photographic evidence is validated via binary file signatures (magic numbers), hashed with SHA-256, stored under private UUID filenames outside the public web root, and streamed only through authenticated route handlers.
3. **Implement an Asynchronous Hybrid AI Pipeline**: Decouple visual defect analysis, perceptual hash duplicate detection, and authenticity scoring into durable background jobs (`ai_jobs`) backed by PostgreSQL row-level locks (`FOR UPDATE SKIP LOCKED`).
4. **Formulate Explainable & Scientifically Honest Triage**: Provide factual visual defect classifications while strictly enforcing the limitation that daytime still photos cannot verify electrical continuity (`NOT_VISUALLY_VERIFIABLE`).
5. **Establish an Audited Repair Resolution Workflow**: Provide ward administrators with an interactive Leaflet map, automated triage filters, and mandatory before/after photographic proof before tickets can transition to `RESOLVED`.

---

## 8. Project Scope
### Within Scope (Implemented & Verified):
- Resident registration, session management, and role-based access control (RBAC).
- Hardware camera viewfinder integration and device GPS acquisition.
- Haversine geofence evaluation against Macche center (`15.8617° N, 74.4578° E`).
- Zero-trust evidence protection and private streaming.
- Atomic report creation generating unique codes (`SLC-YYYY-XXXXXX`).
- Background AI queue with retry limits, exponential backoff, and stale-job recovery.
- Modular vision provider interface (`IVisionProvider`) with mock, OpenAI, and Gemini adapters.
- 64-bit dHash perceptual duplicate detection within 250m spatial radius.
- Multi-factor authenticity risk assessment index.
- Admin dashboard, Leaflet GIS map clustering, human review console, and dual before/after resolution evidence.
- PWA manifest, service worker app-shell precaching, and offline security boundaries.

### Out of Scope / Future Work:
- Custom YOLO neural network training on local Belagavi luminaire datasets.
- Hardware IoT photocell integration or smart grid sensor telemetry.
- Automated municipal contractor billing or financial accounting.
- Direct municipal SMS/WhatsApp gateway integration.

---

## 9. Existing System and Its Limitations

```mermaid
graph TD
    A[Citizen Notices Broken Light] --> B[In-Person Visit / Informal Phone Call]
    B --> C[Manual Paper Register Entry]
    C --> D[Vague Oral Description Given to Lineman]
    D --> E[Lineman Searches Blindly Without Exact Location]
    E --> F[Contractor Claims Verbal Repair Closure]
    F --> G[Ticket Closed in Paper Register Without Photo Proof]
    G -.-> H[Street Frequently Remains Dark: Ghost Repair]
```

### Detailed Limitations:
1. **No Unique Tracking Identity**: Complaints are noted on loose paper or registers. Citizens cannot inquire about ticket progress.
2. **Zero Duplicate Filtering**: Multiple callers report the same outage, cluttering municipal queues.
3. **No Spatial Coordinates**: Searching for poles described by colloquial landmarks wastes vehicle fuel and lineman hours.
4. **Vulnerability to Ghost Repairs**: Maintenance contractors close tickets without physical proof of work.
5. **No Audit Trail**: State changes are not timestamped or attributed to authenticated actors.

---

## 10. Proposed System

```mermaid
graph TD
    A[Citizen Captures Photo & GPS via PWA] --> B[Zero-Trust Validation: Magic Bytes & SHA-256]
    B --> C[Private UUID Storage: storage/private/]
    C --> D[Atomic DB Commit: SLC-YYYY-XXXXXX & ai_jobs Queue]
    D --> E[Async AI Worker: Vision Triage, dHash, Risk Index]
    E --> F[Admin Leaflet GIS Map & Triage Console]
    F --> G[Admin Human Review & Work Order Dispatch]
    G --> H[Lineman Repair & Photographic Evidence Upload]
    H --> I[Dual Before/After Comparison & Audited Resolution]
    I --> J[Citizen Notified via Live Status Timeline]
```

### Key Advantages of Proposed Architecture:
- **Instant Reporting**: Sub-minute citizen submission with verified GPS coordinates.
- **Fast Response**: Report submissions return in < 250ms without waiting for third-party AI APIs.
- **Explainable Triage**: Distinguishes visible physical damage from unverified electrical outages.
- **Duplicate Prevention**: Recommends related tickets within 250m having Hamming distance $\le 10$.
- **Accountability**: Side-by-side before and after photographs prove physical luminaire repair.

---

## 11. Requirements Specification

### 11.1 Software Requirements
- **Operating System**: Windows 10/11, Ubuntu 22.04 LTS, or macOS 13+.
- **Database Engine**: PostgreSQL 16+ with relational constraints and indexing.
- **Runtime Environment**: Node.js v20.x or v24.x (Active LTS) with npm workspaces.
- **Backend Framework**: Express.js 4.21+ with TypeScript 5.7+.
- **Frontend Stack**: React 18, Vite 6, TypeScript, Leaflet 1.9.
- **Testing Framework**: Node.js native test runner (`tsx --test`), Playwright 1.64.
- **Web Standards**: W3C Progressive Web App (PWA) Manifest, Service Workers API, MediaDevices API.

### 11.2 Hardware Requirements
- **Server / Development Machine**:
  - Processor: 64-bit multi-core CPU (Intel Core i5 / AMD Ryzen 5 or higher).
  - RAM: 8 GB minimum (16 GB recommended).
  - Storage: 10 GB free disk space for OS, dependencies, and private image storage.
- **Client Device (Citizen / Administrator)**:
  - Any smartphone, tablet, or desktop computer with a modern HTML5 web browser (Chrome, Edge, Firefox, Safari).
  - Built-in rear camera (minimum 2.0 MP resolution).
  - GPS hardware receiver supporting geolocation with horizontal accuracy $\le 15$ meters.

---

## 12. Functional and Non-Functional Requirements

### 12.1 Functional Requirements (FR)
- **FR-01 (Authentication & RBAC)**: The system shall provide database-backed registration and login. Roles (`RESIDENT`, `ADMIN`) must be strictly enforced on the server using signed JWT tokens and HttpOnly session cookies.
- **FR-02 (Camera & Geolocation Capture)**: The system shall access the device camera to capture live evidence photographs and simultaneously acquire device GPS coordinates.
- **FR-03 (Geofence Validation)**: The system shall evaluate captured coordinates against the Macche community center (`15.8617° N, 74.4578° E`) using the Haversine formula and display an advisory alert if distance exceeds 15 km.
- **FR-04 (Evidence Staging & Integrity)**: The system shall validate image magic numbers, compute SHA-256 digests, store files in private storage, and restrict streaming to authorized users.
- **FR-05 (Report Lifecycle Management)**: The system shall generate unique tracking codes (`SLC-YYYY-XXXXXX`) and enforce valid status transitions (`ALLOWED_STATUS_TRANSITIONS`).
- **FR-06 (Asynchronous AI Processing)**: The system shall enqueue durable background tasks in PostgreSQL and process vision analysis, perceptual hashing, and risk assessment asynchronously.
- **FR-07 (Duplicate Detection)**: The system shall identify exact SHA-256 byte duplicates and 64-bit dHash perceptual duplicates within a 250m spatial radius.
- **FR-08 (Admin Management & Mapping)**: The system shall render an interactive Leaflet map displaying fault markers and allow administrators to filter tickets.
- **FR-09 (Human Review Recording)**: The system shall allow administrators to record formal AI verification remarks (`CONFIRMED`, `INCONCLUSIVE`, `FURTHER_INSPECTION_REQUIRED`).
- **FR-10 (Photographic Resolution)**: The system shall allow administrators to attach photographic evidence of completed repairs before marking tickets `RESOLVED`.

### 12.2 Non-Functional Requirements (NFR)
- **NFR-01 (Performance & Latency)**: Report submission API response latency shall not exceed 350 ms under normal network conditions.
- **NFR-02 (Security & Zero Trust)**: Client-supplied MIME types, file extensions, and user IDs shall never be trusted. Passwords must be hashed using bcrypt with salt rounds $\ge 10$.
- **NFR-03 (Reliability & Idempotency)**: Failed background AI jobs shall be retried up to 3 times with exponential backoff without crashing the primary API.
- **NFR-04 (Auditability)**: Every report status change shall produce an immutable history record in `status_history`.
- **NFR-05 (PWA Offline Safety)**: The PWA service worker shall never cache authenticated user sessions, private report endpoints, or mutation requests.

---

## 13. System Architecture

```mermaid
graph TB
    subgraph Client Layer [PWA Client — apps/web]
        UI[React 18 + Vite SPA]
        Cam[HTML5 Camera & Geolocation]
        SW[PWA Service Worker: App Shell Precaching]
        MapUI[Leaflet GIS Interactive Map]
    end

    subgraph API Layer [Express Backend — apps/api]
        AuthMW[Auth Middleware: JWT & Session Check]
        UploadSvc[Evidence Service: Magic Bytes & SHA-256]
        ReportSvc[Report Service: State Machine & History]
        AdminSvc[Admin Service: Resolution & Triage]
    end

    subgraph AI Pipeline [Asynchronous Engine — apps/api/src/services/ai]
        Queue[PostgreSQL ai_jobs Queue: SKIP LOCKED]
        Vision[IVisionProvider: Mock / OpenAI / Gemini]
        Hash[dHash 64-Bit Perceptual Duplicate Engine]
        Risk[Multi-Signal Authenticity Assessor]
    end

    subgraph Storage & Database Layer
        PG[(PostgreSQL 16 Database: 6 Migrations)]
        Disk[(Private Disk Storage: storage/private/)]
    end

    UI --> AuthMW
    Cam --> UploadSvc
    UploadSvc --> Disk
    UploadSvc --> PG
    UI --> ReportSvc
    ReportSvc --> PG
    ReportSvc -.-> Queue
    Queue --> Vision
    Queue --> Hash
    Queue --> Risk
    Vision --> PG
    Hash --> PG
    Risk --> PG
    AdminSvc --> PG
    MapUI --> AdminSvc
```

---

## 14. Technology Stack & Rationale
1. **React 18 + Vite**: Chosen over heavier frameworks for sub-second hot-module replacement, lean client-side rendering suitable for mobile devices, and modular chunk splitting keeping vendor bundles below 185 kB.
2. **Leaflet.js + OpenStreetMap**: Chosen over Google Maps API to eliminate recurring cloud billing, providing an open-source, lightweight GIS engine that runs smoothly on low-power mobile devices.
3. **Node.js + Express + TypeScript**: Provides asynchronous event-driven I/O ideal for handling concurrent report uploads, paired with end-to-end type safety shared across both API and client.
4. **PostgreSQL 16**: Selected for relational integrity, foreign key cascading constraints, transactional atomicity, and native support for `FOR UPDATE SKIP LOCKED` concurrent job claiming.
5. **SHA-256 & 64-bit dHash**: SHA-256 guarantees cryptographic byte integrity, while dHash computes a 64-bit difference gradient bitstring that measures visual similarity under image compression.

---

## 15. Database Design and Entity Relationship (ER) Model

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : maintains
    USERS ||--o{ REPORTS : submits
    USERS ||--o{ STATUS_HISTORY : creates
    USERS ||--o{ AUDIT_LOGS : generates
    EVIDENCE_UPLOADS ||--o| REPORTS : attaches_initial
    EVIDENCE_UPLOADS ||--o| REPORTS : attaches_repair
    REPORTS ||--o{ STATUS_HISTORY : logs_transitions
    REPORTS ||--o| AI_JOBS : enqueues
    REPORTS ||--o| AI_ANALYSIS : receives
    AI_JOBS ||--o| AI_ANALYSIS : produces

    USERS {
        uuid id PK
        string email UK
        string password_hash
        string full_name
        string phone_number
        string role
        boolean is_active
        timestamp created_at
    }

    EVIDENCE_UPLOADS {
        uuid id PK
        uuid user_id FK
        string storage_path
        string mime_type
        bigint file_size_bytes
        string sha256_hash
        string phash
        numeric latitude
        numeric longitude
        numeric gps_accuracy_meters
        timestamp client_captured_at
        timestamp server_received_at
    }

    REPORTS {
        uuid id PK
        string report_code UK
        uuid user_id FK
        string category
        text description
        string status
        numeric latitude
        numeric longitude
        string ward_village
        uuid evidence_id FK
        uuid repair_evidence_id FK
        uuid resolved_by FK
        text resolution_notes
        timestamp resolved_at
        timestamp created_at
    }

    STATUS_HISTORY {
        uuid id PK
        uuid report_id FK
        string previous_status
        string new_status
        uuid changed_by FK
        text remarks
        timestamp created_at
    }

    AI_JOBS {
        uuid id PK
        uuid report_id FK
        string status
        int attempt_count
        int max_attempts
        string locked_by
        timestamp locked_at
        timestamp created_at
    }

    AI_ANALYSIS {
        uuid id PK
        uuid report_id FK
        uuid job_id FK
        boolean streetlight_detected
        string fault_category
        numeric fault_confidence
        numeric severity_score
        string composite_risk_level
        jsonb visual_findings
        jsonb authenticity_findings
        jsonb duplicate_findings
        string review_state
        uuid reviewed_by FK
        timestamp reviewed_at
        text review_remarks
    }
```

---

## 16. Use-Case Diagram

```mermaid
graph LR
    subgraph Resident Actor
        R[Resident Citizen]
    end

    subgraph Streetlight Care System
        UC1[Register & Sign In]
        UC2[Capture Streetlight Photo & GPS]
        UC3[Submit Fault Grievance]
        UC4[Track Report Status Timeline]
        UC5[View Explainable AI Advisory Findings]
        UC6[Inspect Resolved Before/After Photo]

        UC7[View Operational Ward Metrics]
        UC8[Inspect Interactive Leaflet Map Pins]
        UC9[Review AI Telemetry & Authenticity Risk]
        UC10[Record Formal Human Verification Decision]
        UC11[Update Status: PENDING_VERIFICATION / IN_PROGRESS]
        UC12[Attach Repair Evidence & Mark RESOLVED]
    end

    subgraph Administrator Actor
        A[Municipal Administrator / Engineer]
    end

    R --> UC1
    R --> UC2
    R --> UC3
    R --> UC4
    R --> UC5
    R --> UC6

    A --> UC1
    A --> UC7
    A --> UC8
    A --> UC9
    A --> UC10
    A --> UC11
    A --> UC12
```

---

## 17. Report Lifecycle & State Transition Diagram

```mermaid
stateDiagram-v2
    [*] --> SUBMITTED : Citizen submits report via PWA

    SUBMITTED --> PENDING_VERIFICATION : Admin initiates triage verification
    SUBMITTED --> DUPLICATE : Confirmed duplicate of existing ticket
    SUBMITTED --> REJECTED : Out of jurisdiction / Invalid submission
    SUBMITTED --> NEEDS_MORE_INFORMATION : Photo unclear / Location ambiguous

    PENDING_VERIFICATION --> VERIFIED : Field inspection confirms fault
    PENDING_VERIFICATION --> IN_PROGRESS : Maintenance crew dispatched with parts
    PENDING_VERIFICATION --> REJECTED : Defect not found in field

    IN_PROGRESS --> RESOLVED : Repair completed with photographic evidence
    IN_PROGRESS --> NEEDS_MORE_INFORMATION : Special parts / power outage pending

    RESOLVED --> [*] : Closed with public before/after audit proof
```

---

## 18. Camera and GPS Evidence Workflow
1. **Device Sensor Intake**: Hardware access via `navigator.mediaDevices` triggers rear camera (`facingMode: 'environment'`). Geolocation API retrieves device coordinates and accuracy radius.
2. **Haversine Geofence Evaluation**: Distance to Macche center is calculated as:
   $$d = 2R \arcsin\left(\sqrt{\sin^2\left(\frac{\Delta\phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta\lambda}{2}\right)}\right)$$
   Where $R = 6371\text{ km}$, $\phi_1, \lambda_1$ are Macche center coordinates, and $\phi_2, \lambda_2$ are device coordinates.
3. **Evidence Staging**: Photo buffer is posted to `POST /api/v1/evidence`. The server validates magic bytes, writes to private disk storage, and returns a secure UUID.
4. **Report Binding**: When `POST /api/v1/reports` is invoked, the staged evidence is locked and bound atomically. A partial unique index guarantees evidence cannot be re-used across multiple reports.

---

## 19. AI Vision Pipeline
1. **Provider Abstraction (`IVisionProvider`)**: Standardized interface supporting mock execution (local testing), OpenAI GPT-4o-mini, and Google Gemini 1.5 Flash.
2. **Visual Observations**: Determines whether a streetlight luminaire is present, evaluates physical defects (broken glass, leaning pole, open wiring), and scores visual severity (`LOW`, `MEDIUM`, `HIGH`).
3. **Scientific Invariant Enforcement**:
   - Still photos **cannot prove electrical continuity or intermittent night flickering**.
   - For `OUTAGE` and `FLICKERING` categories without physical casing damage, the provider returns `NOT_VISUALLY_VERIFIABLE`.
   - Explains to residents that daytime photos cannot confirm nighttime electrical operation and that a physical field inspection is required.

---

## 20. Duplicate Detection Methodology
1. **Exact Byte Matching**: Server-computed SHA-256 hash detects identical uploaded files.
2. **Perceptual Difference Hashing (dHash)**:
   - Resizes image to 9×8 grayscale pixels.
   - Compares adjacent horizontal pixels: bit = 1 if $P_{x} > P_{x+1}$, else 0.
   - Produces a compact 64-bit hexadecimal string.
   - Computes **Hamming distance** (number of differing bits) against existing images.
3. **Spatial Candidate Bounding**:
   - Instead of scanning all historical reports, candidates are filtered within a **250-meter geographic radius** using stored GPS coordinates.
   - Candidates with Hamming distance $\le 10$ bits are flagged as suspected duplicates for administrative review.

---

## 21. Multi-Signal Authenticity Risk Assessment
The system aggregates independent signals into a provisional **Authenticity Risk Index**:
1. Dedicated AI-generated-image detector output (Sightengine score / classification).
2. Exact SHA-256 hash match against previous reports.
3. Perceptual dHash visual similarity within 250m.
4. Camera capture flow latency (comparing client capture timestamp against server received timestamp).
5. GPS accuracy radius and geographic consistency.

### Ethical Safeguards:
- **Missing EXIF is NOT treated as fraud**: Web browsers, mobile canvas elements, and privacy tools regularly strip EXIF metadata from authentic photos.
- **Outside geofence is NOT fraud**: Coordinates outside Macche represent a location discrepancy, not image fabrication.
- **Human Authority**: The risk index is strictly advisory. Only an authorized administrator can confirm, reject, or request further inspection.

---

## 22. Administrator Verification and Repair Workflow
1. **Triage Console**: Administrator reviews incoming reports in the queue, sorted by submission date or severity.
2. **Evidence Inspection**: Original evidence is streamed securely without exposing filesystem paths.
3. **AI Telemetry Review**: Administrator inspects streetlight presence, suggested fault category, duplicate candidates, and authenticity signals.
4. **Human Review Decision**: Administrator records formal review remarks (`CONFIRMED`, `INCONCLUSIVE`, `FURTHER_INSPECTION_REQUIRED`) that are permanently saved in PostgreSQL.
5. **Work Order Dispatch**: Status is updated to `IN_PROGRESS` with crew assignment remarks.
6. **Mandatory Repair Evidence**: When the repair is finished, photographic evidence of the illuminated luminaire is uploaded, resolution notes are added, and the report is marked `RESOLVED`.
7. **Side-by-Side Audit**: Citizens view the initial damaged photo and the completed repair photo side-by-side in their report timeline.

---

## 23. Privacy and Security Considerations
1. **Zero-Trust Client Input**: Client filenames, MIME types, and roles are discarded. File signatures and server sessions are authoritative.
2. **Private Storage Isolation**: Uploads are stored outside the web root with UUID filenames. Direct static file mounting is disabled.
3. **Session Security**: Authentication tokens are delivered strictly via `HttpOnly`, `SameSite=Lax` cookies, preventing XSS token exfiltration.
4. **Third-Party AI Privacy**: Evidence is never sent to external AI providers unless `AI_EXTERNAL_PROCESSING_ENABLED=true` is affirmatively enabled by the administrator.
5. **PostgreSQL Production Hardening**: Development cluster uses loopback trust authentication; production deployment requires `scram-sha-256` password authentication and TLS encryption (`sslmode=require`).
6. **PWA Offline Safety**: The Service Worker caches only public app shell assets. Sensitive APIs, user profiles, reports, and mutation endpoints are strictly network-only.

---

## 24. Implementation Details
- **Monorepo Structure**: Managed via npm workspaces across `apps/web`, `apps/api`, and `packages/shared`.
- **Database Migrations**: 6 SQL migration scripts managed by `migrate.ts` tracking applied state in `_migrations`.
- **Concurrency Control**: Asynchronous background jobs use PostgreSQL's `SELECT ... FOR UPDATE SKIP LOCKED` to prevent race conditions across worker processes.
- **Bundle Optimization**: Rollup manual chunking splits `vendor-react` (134 kB), `vendor-leaflet` (149 kB), and `vendor-icons` (32 kB), ensuring instant PWA load times on mobile connections.

---

## 25. Test Strategy
Testing follows a multi-tiered verification hierarchy:
1. **Schema & Contract Tests**: Validates Zod schemas, enum values, and Haversine distance functions in `packages/shared`.
2. **API Integration Tests**: Executes end-to-end HTTP requests against an isolated PostgreSQL database testing authentication, evidence processing, report state transitions, admin resolution, and AI background job claiming.
3. **End-to-End Browser Automation**: Uses Playwright to simulate the full citizen and administrator journey, verify PWA offline behavior, test mobile viewports, and capture high-resolution screenshots.
4. **Cross-Browser Verification**: Tests rendering across Chromium and Microsoft Edge channels.
5. **Security Regression Tests**: Verifies that residents cannot access foreign reports (403), cannot attach foreign evidence, and cannot update report statuses.

---

## 26. Test Results and Limitations

### Test Summary Matrix:
| Test Category | Total Tests | Passed | Failed | Execution Time | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Shared Schema Validation | 3 | 3 | 0 | 761 ms | **100% PASS** |
| API Integration Test Suite | 88 | 88 | 0 | 70.1 s | **100% PASS** |
| TypeScript Production Builds | 2 | 2 | 0 | 15.6 s | **CLEAN (0 Errors)** |
| Playwright E2E Verification | 1 | 1 | 0 | 45.2 s | **100% PASS** |
| **Overall Project Quality** | **94** | **94** | **0** | — | **0 FAILURES** |

### Verified Test Assertions (Highlights):
- Initial report status is strictly `SUBMITTED`.
- The same evidence photo cannot be attached to multiple reports (409 Conflict).
- Expired or foreign evidence IDs are rejected (400 / 403).
- Concurrent submissions generate collision-free report codes (`SLC-YYYY-XXXXXX`).
- Two workers cannot claim the same AI job concurrently (`FOR UPDATE SKIP LOCKED`).
- Missing GPS coordinates do not crash the duplicate or authenticity pipelines.
- Missing EXIF metadata does not produce a false high-risk score.
- Reports outside the Macche geofence generate an alert but are not rejected.
- Residents receive 403 Forbidden when attempting to access foreign reports or admin routes.

---

## 27. Screenshots of Actual Application Screens

### 27.1 Resident Report Detail with Explainable AI Advisory Findings
The citizen view presents the report tracking code, status badge, fault details, and an explainable AI advisory card noting that still photos cannot verify electrical continuity:
![Resident AI Advisory Findings](file:///c:/streetlight-fault-system/docs/screenshots/phase6_resident_ai_advisory.png)

### 27.2 Administrator Inspection Console & AI Telemetry
The administrative inspection console displays visual defect findings, duplicate candidates, and multi-factor authenticity signals alongside human review controls:
![Admin AI Telemetry Console](file:///c:/streetlight-fault-system/docs/screenshots/phase6_admin_ai_telemetry.png)

### 27.3 Interactive Leaflet Geospatial Ward Map
Interactive GIS map displaying clustered streetlight fault markers across Macche, Belagavi:
![Macche Interactive Map](file:///c:/streetlight-fault-system/docs/screenshots/phase6_map_view.png)

### 27.4 Before and After Repair Photographic Resolution
Administrative resolution panel displaying the initial damaged luminaire photo side-by-side with the completed repair photo:
![Before/After Resolution Panel](file:///c:/streetlight-fault-system/docs/screenshots/phase6_admin_resolution_panel.png)

### 27.5 PWA Offline Reliability Mode
Verification of the PWA offline alert banner displayed when network connectivity drops:
![PWA Offline Alert Banner](file:///c:/streetlight-fault-system/docs/screenshots/phase6_pwa_offline_mode.png)

### 27.6 Mobile Responsive Viewport (390 × 844)
Mobile PWA layout featuring bottom navigation, responsive cards, and touch-friendly controls:
![Mobile Responsive Viewport](file:///c:/streetlight-fault-system/docs/screenshots/phase6_mobile_viewport_390.png)

---

## 28. Field Survey Methodology and Results
A structured community survey instrument was designed for Macche Ward 58 residents. The survey evaluates outage frequency, municipal repair latencies, safety impacts on women and commuters, and willingness to adopt a mobile reporting app.

In accordance with VTU academic integrity standards, no survey response counts or percentages have been fabricated. The full bilingual questionnaire and data-entry ledger are detailed in `docs/vtu/field_survey_analysis_template.md`. Field data entry remains pending final collation from community survey forms.

---

## 29. Community Impact and Expected Benefits
1. **Public Safety Enhancement**: Accelerating streetlight repairs eliminates dark transit zones along the Belagavi-Khanapur highway, reducing night accidents and street crime risks.
2. **Empowerment of Women & Night Workers**: Improved lighting provides female workers and students with the confidence to travel safely after dark.
3. **Municipal Efficiency**: Automated duplicate filtering and GPS coordinates save municipal inspection crews hundreds of hours of wasted travel time.
4. **Contractor Accountability**: Mandatory before/after repair photographs eliminate ghost repairs and ensure municipal tax funds deliver working infrastructure.

---

## 30. Cost and Feasibility Analysis
- **Software Licensing**: Zero recurring cost. Built entirely with open-source technologies (PostgreSQL, Leaflet, React, Node.js).
- **Hosting Feasibility**: The lightweight Node.js API and PostgreSQL database can run on a modest municipal virtual machine (2 vCPUs, 4 GB RAM) for less than ₹1,500/month.
- **Client Deployment**: Delivered as a Progressive Web App (PWA), eliminating Google Play Store / Apple App Store developer fees and bypasses installation friction.

---

## 31. Limitations
1. **Vision Model Domain Gap**: General-purpose vision models (GPT-4o-mini, Gemini) lack fine-tuning on local Indian municipal utility fixtures.
2. **Daytime Photography Constraint**: Daytime still photos inherently cannot establish nighttime electrical power continuity or intermittent flickering.
3. **Local Testing Context**: Automated test suites operate against deterministic mock AI providers; live external APIs require third-party production credentials.
4. **Browser Testing Availability**: Playwright testing was conducted on Chromium and Microsoft Edge; Firefox and WebKit binaries were not installed locally in the evaluation environment.

---

## 32. Future Enhancements
1. **Custom YOLOv11 Neural Network**: Train an edge-optimized object detector on a dedicated dataset of 2,000+ annotated Karnataka municipal streetlight fixtures.
2. **Multilingual Voice Reporting**: Integrate Kannada and Marathi speech-to-text for non-literate residents.
3. **IoT Feeder Telemetry**: Connect LoRaWAN energy meters to municipal feeder panels to automatically generate outage reports when circuit currents drop to zero.
4. **Municipal ERP Integration**: Connect API webhooks directly to Belagavi City Corporation (BCC) contractor dispatch systems.

---

## 33. Conclusion
Streetlight Care successfully demonstrates that modern computer science principles—type-safe full-stack architectures, cryptographic evidence protection, relational integrity, explainable AI, and mobile Progressive Web Apps—can directly improve civic governance in semi-urban communities like Macche, Belagavi.

By replacing untracked paper registers with an audited, spatially verified, and photo-documented digital platform, the system establishes a new standard for community infrastructure monitoring: **Report. Verify. Repair.**

---

## 34. References
1. Belagavi City Corporation, *Municipal Ward Boundaries & Public Lighting Infrastructure Guidelines*, Belagavi, Karnataka.
2. Visvesvaraya Technological University, *Community Project Guidelines for Bachelor of Engineering (CSE)*, 2025–2026.
3. Fielding, R. T., *Architectural Styles and the Design of Network-based Software Architectures*, Doctoral Dissertation, UC Irvine, 2000.
4. PostgreSQL Global Development Group, *PostgreSQL 16 Documentation: Concurrency Control and Explicit Locking*, 2024.
5. W3C, *Progressive Web Applications Architecture and Service Worker Specification*, World Wide Web Consortium, 2023.
6. Zauner, C., *Implementation and Benchmarking of Perceptual Image Hash Functions*, Master's Thesis, Upper Austria University of Applied Sciences, 2010.
7. National Institute of Standards and Technology (NIST), *Secure Hash Standard (SHS)*, FIPS PUB 180-4, 2015.

---

## 35. Appendices

### Appendix A: Standardized Field Survey Questionnaire
*(Reproduced from `docs/vtu/field_survey_analysis_template.md`)*
- Section 1: Demographics (Age, Gender, Occupation, Neighborhood in Macche).
- Section 2: Streetlight Outage Frequency, Repair Latencies, and Safety Impact.
- Section 3: Grievance Redressal Experience and Willingness to Use Mobile App.

### Appendix B: Test Execution Logs Summary
- Total API Integration Tests: 88 (100% Passed).
- Total Shared Tests: 3 (100% Passed).
- Playwright End-to-End Verification: 0 Failures.
- Database Migrations Verified: 001 through 006.
