# Streetlight Care — VTU Comprehensive Viva Voce Examination Guide
**Subject**: VTU Community Project / Final Year Project for Computer Science and Engineering  
**Project**: Streetlight Care — AI-Assisted Streetlight Fault Reporting and Monitoring System for Macche, Belagavi  
**Target Audience**: Students preparing for project defense, internal/external VTU examiners  

---

## Category 1: System Architecture & Technology Stack

### Q1: Why did you choose a monolithic monorepo structure instead of independent microservices?
**Answer**:
For a municipal community project serving a single geographic zone (Macche, Belagavi), a monorepo architecture (using npm workspaces) provides:
1. **Single Source of Truth**: Shared domain models, validation schemas (Zod), and TypeScript types (`@streetlight-care/shared`) are shared directly between the API and frontend without package publishing latency.
2. **Atomic Commits & Versioning**: Frontend UI features, backend route handlers, and database migration scripts are tracked and tested together under synchronized git commits.
3. **Operational Simplicity**: Microservices introduce distributed transaction overhead, network latency, and complex service orchestration that are unnecessary and cost-prohibitive for municipal civic projects. A modular monolithic backend with decoupled asynchronous background workers scales easily to thousands of daily reports while maintaining operational simplicity.

---

### Q2: What is the rationale for using React + Vite over traditional Next.js or plain HTML/JS?
**Answer**:
1. **Client-Side Progressive Web App (PWA) Capabilities**: Streetlight Care requires offline application shell caching, direct camera stream hardware access via `navigator.mediaDevices`, and geolocation tracking (`navigator.geolocation`). Vite creates an ultra-lean, static client bundle that can be cached on a mobile device as a standalone PWA.
2. **Development Speed and Optimization**: Vite leverages native ES modules (ESM) and Rollup code-splitting, producing optimized chunk sizes (vendor react, vendor leaflet, vendor icons, all under 185 kB) without server-side rendering (SSR) overhead.
3. **Decoupled API Contract**: By building a standalone SPA client, the backend remains a clean RESTful JSON API that can easily power future native Android/iOS apps or municipal IoT integrations.

---

### Q3: Why PostgreSQL instead of a NoSQL database like MongoDB?
**Answer**:
Civic grievance management is inherently **transactional, relational, and audit-sensitive**:
1. **ACID Transactions**: Staging evidence, creating unique report codes (`SLC-YYYY-XXXXXX`), and inserting initial status history must succeed or fail as an atomic transaction. A partial write compromises civic trust.
2. **Referential Integrity**: Foreign keys strictly link reports to authentic user accounts, private image uploads to reports, and status history entries to users.
3. **Row-Level Concurrency Control**: Job claiming in the AI background queue uses PostgreSQL's `SELECT ... FOR UPDATE SKIP LOCKED`, which allows multiple concurrent worker processes to pick up pending jobs without race conditions or deadlocks.
4. **Spatial Indexing & Queries**: PostgreSQL allows efficient bounding-box queries for nearby duplicate candidate filtering using stored latitude and longitude coordinates.

---

## Category 2: Security & Evidence Protection

### Q4: How do you prevent malicious users from uploading dangerous executable files disguised as photos?
**Answer**:
We employ a **defense-in-depth image verification pipeline**:
1. **Multer Memory Buffer Intake**: The file is initially captured into memory with a strict 10 MB size limit.
2. **Magic-Number Binary Inspection**: Rather than trusting client-supplied MIME types or file extensions, the server inspects the first several bytes (magic numbers) of the buffer:
   - JPEG: `0xFF 0xD8 0xFF`
   - PNG: `0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A`
   - WebP: `'RIFF'` (bytes 0–3) + `'WEBP'` (bytes 8–11)
3. **Image Dimension & Decompression Bomb Checks**: Checks ensure the image dimensions are valid (width and height ≥ 1 px) and cannot trigger memory exhaustion bombs.
4. **Authoritative Server SHA-256**: The server computes a SHA-256 digest of the raw bytes.
5. **Private Storage Isolation**: Uploaded files are renamed to server-generated UUIDs (e.g. `d4e5f6...png`) and stored in `storage/private/`, completely outside the public web root. Public static file serving is disabled; images can only be retrieved through an authenticated streaming controller.

---

### Q5: How is Role-Based Access Control (RBAC) enforced between Residents and Administrators?
**Answer**:
1. **Server-Side Enforcement**: Client-sent role claims are strictly ignored. The user's role (`RESIDENT` or `ADMIN`) is embedded in a signed, tamper-proof JSON Web Token (JWT) issued upon verified login.
2. **Session Verification**: The token is stored in an `HttpOnly` cookie and validated against the PostgreSQL `sessions` table on every request by `authMiddleware.ts`.
3. **Route Guards**:
   - Routes under `/api/v1/admin/*` require the `requireAdmin` middleware. Any resident user attempting to invoke these routes receives a `403 Forbidden` error.
   - Resident endpoints (e.g., `GET /api/v1/reports/:id`) enforce data ownership: residents can only retrieve their own reports, while administrators can inspect community reports.
4. **Admin Account Protection**: Administrators cannot register via the public signup page; the registration route hardcodes `role = UserRole.RESIDENT`. Admin accounts are provisioned exclusively via a secure CLI seeder (`npm run seed:admin`) using environment variables.

---

## Category 3: Hybrid AI Pipeline & Scientific Rigor

### Q6: Can a single daytime photo prove that a streetlight does not turn on at night?
**Answer**:
**No. A single still photograph cannot prove an electrical outage or intermittent flickering.**
This is an essential scientific and engineering limitation that we explicitly document:
- A still photo captures physical geometry, casing condition, broken glass, pole tilt, or severed cables. It **cannot verify electrical current flow, ballast health, photocell switching, or night operation**.
- In our vision analysis schema (`VisionAnalysisResultSchema`), when a report category is `OUTAGE` or `FLICKERING` and the physical fixture appears intact, the system explicitly returns `NOT_VISUALLY_VERIFIABLE`.
- The system explains to both the resident and the administrator that functional electrical verification requires a physical nighttime field inspection or video test.
- We never invent high-confidence predictions when the evidence is fundamentally incapable of proving the defect.

---

### Q7: What is the difference between exact duplicate detection and perceptual duplicate detection?
**Answer**:
1. **Exact Duplicate Detection (SHA-256)**:
   - Computes a 256-bit cryptographic digest of the exact file bytes.
   - If two residents upload the exact same file byte-for-byte, the SHA-256 hashes match identically (Hamming distance = 0).
   - Limitation: Changing a single byte (e.g. image recompression, resizing, slight crop) completely changes the SHA-256 hash (avalanche effect).
2. **Perceptual Duplicate Detection (dHash — Difference Hash)**:
   - Uses a 64-bit difference hash algorithm: the image is converted to grayscale, downscaled to 9×8 pixels, and adjacent horizontal pixel gradients are compared to produce a 64-bit binary bitstring.
   - Visually identical or near-identical images produce nearly identical bitstrings even if compressed, resized, or saved in a different format.
   - We calculate the **Hamming distance** (number of differing bits). A Hamming distance ≤ 10 indicates a high visual similarity candidate.
3. **Spatial Filtering**:
   - To avoid expensive $O(N)$ comparisons across the entire database, candidate comparison is constrained to existing reports within a configurable **250-meter geographic radius** using indexed coordinates.

---

### Q8: Does the authenticity pipeline claim to mathematically "prove" an image is real or fake?
**Answer**:
**No. Streetlight Care never makes the scientifically unsupportable claim that AI can prove an image is real or fake.**
Instead, the system calculates a multi-factor **Authenticity Risk Index** based on transparent, independent signals:
1. **Dedicated AI-Generated-Image Detector** (e.g., Sightengine / Provisional Mock): Returns provider score and risk classification (`LOW_RISK`, `MEDIUM_RISK`, `HIGH_RISK`, `INCONCLUSIVE`).
2. **Exact SHA-256 Match**: Checks if the file bytes were already used in a previous report.
3. **Perceptual Similarity**: Checks if the photo visually matches another report within 250m.
4. **Capture Flow Signals**: Compares client capture timestamp against server arrival latency.
5. **GPS Precision & Geographic Bounds**: Checks GPS accuracy in meters and whether coordinates are within the Macche study area.
6. **Important Invariant**: Missing EXIF data is **never** treated as proof of fraud, because mobile browser cameras, canvas elements, and privacy extensions regularly strip EXIF metadata from authentic photographs.
7. **Human Authority**: The AI output is strictly advisory. Only an authorized human administrator can accept, reject, or mark a report for further field inspection.

---

## Category 4: Asynchronous Processing & State Machine

### Q9: Why is AI analysis processed asynchronously in the background instead of during report submission?
**Answer**:
1. **User Experience & Responsiveness**: Calling third-party vision APIs or performing image hash comparisons can take anywhere from 1.5 to 15 seconds. Making a mobile citizen wait on an open HTTP connection leads to request timeouts, duplicate retries, and high perceived latency.
2. **Reliability & Idempotency**: If the third-party AI provider experiences temporary downtime or rate-limiting, the report submission must not fail. The report is committed immediately to PostgreSQL with status `SUBMITTED`, and an asynchronous task is enqueued in the `ai_jobs` table.
3. **Retry Strategy**: The background queue enforces exponential backoff and a maximum retry limit (`AI_MAX_RETRIES = 3`).
4. **Concurrency Safety**: Multiple workers claim jobs using `FOR UPDATE SKIP LOCKED`, preventing two workers from processing the same job simultaneously.

---

### Q10: What are the lifecycle states of a report, and how are illegal transitions prevented?
**Answer**:
The report lifecycle is governed by a finite state machine:
```
SUBMITTED ──► PENDING_VERIFICATION ──► IN_PROGRESS ──► RESOLVED
    │                   │                   │
    ├─► DUPLICATE       ├─► REJECTED        └─► NEEDS_MORE_INFORMATION
    └─► REJECTED        └─► DUPLICATE
```
- In `reportService.ts`, every transition is validated against `ALLOWED_STATUS_TRANSITIONS`.
- Direct illegal leaps (e.g., jumping from `SUBMITTED` directly to `RESOLVED` without an administrative inspection remark) are rejected with `400 Bad Request`.
- Status updates must be executed by an authorized `ADMIN`.
- Every transition commits an immutable record into `status_history` and `audit_logs`, tracking the actor ID, previous status, next status, timestamp, and mandatory remarks.

---

### Q11: How does the system prevent "Ghost Resolutions" by maintenance contractors?
**Answer**:
In traditional civic setups, contractors verbally report that a light has been fixed and close the ticket without proof.
Streetlight Care solves this via **Mandatory Repair Evidence Resolution**:
1. When an administrator marks a ticket as `RESOLVED` via `POST /api/v1/admin/reports/:id/resolution`, they must submit formal resolution notes and can attach photographic evidence of the repaired, illuminated fixture.
2. The repair photo undergoes the exact same security inspection (magic bytes, SHA-256, private storage UUID).
3. The report stores both `evidence_id` (initial fault photo) and `repair_evidence_id` (completed repair photo).
4. In the resident's ticket detail view and the public portal, the citizen sees the **Before and After Photographs side-by-side**, providing photographic proof of civic work.

---

## Category 5: Progressive Web App & Offline Capabilities

### Q12: What are the offline security rules enforced by your Service Worker?
**Answer**:
In accordance with municipal data security principles:
1. **Network-Only for Sensitive APIs**: The Service Worker (`sw.js`) explicitly intercepts and passes through all requests matching `/api/*` directly to the network without caching.
2. **Never Cache**:
   - Authentication tokens or cookies
   - User profile endpoints (`/api/v1/auth/me`)
   - Private resident reports (`/api/v1/reports/*`)
   - Private evidence image streams (`/api/v1/evidence/*`)
   - Administrative triage data (`/api/v1/admin/*`)
   - Mutation requests (`POST`, `PATCH`, `PUT`, `DELETE`)
3. **Safe Offline Behavior**: If a device loses internet connectivity, the app displays a prominent **Offline Mode Banner**. When a resident attempts to submit a report while offline, the app safely alerts them that an active internet connection is required to stage evidence and commit to the municipal database, preventing false submission receipts.
4. **Public App Shell Only**: Caching is restricted strictly to static UI assets (`index.html`, compiled `.js`/`.css` bundles, SVG/PNG icons, web fonts, and Leaflet map stylesheets).

---

## Summary Checklist for Students
- Know your database tables: `users`, `sessions`, `reports`, `evidence_uploads`, `images`, `status_history`, `ai_jobs`, `ai_analysis`, `audit_logs`.
- Remember coordinates for Macche, Belagavi: `15.8617° N, 74.4578° E`.
- Know the report code format: `SLC-YYYY-XXXXXX` (e.g. `SLC-2026-000497`).
- Emphasize that AI findings are advisory aids for municipal human verification, not autonomous decision-makers.
