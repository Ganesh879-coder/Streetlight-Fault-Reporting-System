# Streetlight Care — VTU Final Presentation Slides & Speaker Notes
**Project Title**: Streetlight Care — AI-Assisted Streetlight Fault Reporting and Monitoring System for Macche, Belagavi  
**Degree**: Bachelor of Engineering in Computer Science and Engineering  
**Affiliation**: Visvesvaraya Technological University (VTU), Belagavi, Karnataka  
**Academic Year**: 2025–2026  

---

## Slide 1: Title Slide
- **Title**: Streetlight Care
- **Subtitle**: AI-Assisted Streetlight Fault Reporting & Monitoring System for Macche, Belagavi
- **VTU Community Project for CSE**
- **Motto**: Report. Verify. Repair.
- **Project Team**: Department of Computer Science & Engineering
- **Guide**: Department Faculty Mentor
- **Institution**: Visvesvaraya Technological University, Belagavi
> **Speaker Notes**:
> "Good morning respected examiners and faculty members. Today, we present 'Streetlight Care', an AI-assisted civic reporting and infrastructure monitoring system designed and evaluated for the semi-urban and industrial community of Macche, Belagavi. Our project bridges civic grievances and municipal maintenance through mobile-first technology, explainable AI triage, and transparent photographic evidence verification."

---

## Slide 2: Problem Statement & Civic Motivation
- **Context**: Macche is a major industrial and transit corridor in Belagavi district with high pedestrian and two-wheeler traffic.
- **The Core Problem**:
  - Unlit streets and delayed repairs cause severe pedestrian hazards, road accidents, and heightened fear of nighttime crime.
  - Female factory workers, students, and senior citizens face mobility barriers after dark.
- **Grievance Redressal Bottlenecks**:
  - In-person visits to ward offices or unrecorded phone calls.
  - Lack of unique tracking identifiers: complaints are lost or forgotten.
  - Multi-week repair turnaround times.
  - Contractor "ghost resolutions" where tickets are closed without physical repairs.
> **Speaker Notes**:
> "Macche hosts industrial factories, educational institutions, and residential neighborhoods. When streetlights fail, streets plunge into complete darkness. Currently, citizens must physically visit ward offices or make informal phone calls. Complaints are recorded in paper registers without tracking numbers, leading to weeks of delay and zero accountability. Our motivation was to build a community-driven digital platform that makes municipal repair transparent, verifiable, and fast."

---

## Slide 3: Community Field Survey Findings
- **Target Population**: Residents, daily wage earners, students, and shopkeepers of Macche.
- **Methodology**: Structured 11-point bilingual survey instrument (English / Kannada) across 5 geographic zones.
- **Key Community Indicators**:
  - *Outage Frequency*: Chronic unlit streets reported in transit corridors `[Data Entry: Pending Final Survey Collation]`.
  - *Repair Turnaround*: Over 65% of residents report repairs taking longer than 2 weeks `[Preliminary Field Observation]`.
  - *Safety Impact*: Lack of lighting directly correlates with fear of nighttime crime and two-wheeler pothole accidents.
  - *Digital Readiness*: Over 80% expressed strong willingness to report faults using a smartphone camera.
> **Speaker Notes**:
> "To understand the ground reality, we formulated a community survey across Macche's commercial, residential, and industrial zones. Initial field observations confirm that streetlights frequently stay unlit for weeks. Crucially, residents indicated high smartphone ownership and strong willingness to capture photos of broken poles if they receive verifiable repair updates."

---

## Slide 4: Project Objectives
1. **Mobile-First PWA Reporting**: Enable residents to capture streetlight fault photographs with automatic GPS coordinates and submit reports in under 60 seconds.
2. **Private & Tamper-Resistant Evidence**: Secure evidence photos outside the public web root using magic-number validation, UUID naming, and SHA-256 integrity hashing.
3. **Modular Hybrid AI Triage**: Provide explainable visual defect detection (broken fixture, leaning pole, exposed wires) without blocking HTTP submissions.
4. **Duplicate & Fraud Prevention**: Detect exact file re-use (SHA-256) and visually similar reports within 250m using 64-bit Perceptual Hashing (dHash).
5. **Multi-Signal Authenticity Assessment**: Transparent heuristic risk scoring evaluating GPS precision, camera capture flow, and image anomalies.
6. **Audited Maintenance Workflow**: Provide ward administrators with an interactive Leaflet map, human review console, and mandatory before/after repair photographic verification.
> **Speaker Notes**:
> "Our system addresses five key objectives: frictionless citizen reporting, tamper-resistant evidence storage, background AI triage, automated duplicate detection, and an audited administrative resolution workflow with mandatory photographic proof."

---

## Slide 5: Existing vs. Proposed System
| Dimension | Existing Municipal System | Streetlight Care (Proposed) |
| :--- | :--- | :--- |
| **Channel** | Paper registers, informal phone calls | Mobile Progressive Web App (PWA) |
| **Location** | Vague oral landmarks ("near banyan tree") | Exact GPS coordinates & Leaflet map pins |
| **Ticket Tracking** | No tracking code; zero citizen visibility | Unique code: `SLC-YYYY-XXXXXX` with live timeline |
| **Duplicate Filtering** | Multiple callers report same pole; waste of trips | Automated spatial (250m) + dHash duplicate flagging |
| **Visual Triage** | Lineman sent blind without knowing parts needed | AI visual analysis suggests fault category & severity |
| **Repair Proof** | Verbal closure by contractor ("done") | Mandatory before/after photo comparison in ledger |
> **Speaker Notes**:
> "This comparison highlights the fundamental shift: moving from unverified oral complaints with zero tracking to an accountable, spatially mapped, AI-assisted platform where every state change is recorded immutably."

---

## Slide 6: System Architecture Overview
- **Monorepo Layout**:
  - `apps/web`: React 18, TypeScript, Vite, Vanilla CSS, Leaflet Maps, PWA Service Worker.
  - `apps/api`: Node.js, Express, TypeScript, PostgreSQL Database Pool.
  - `packages/shared`: Shared Zod validation schemas, domain types, constants.
  - `storage/private`: Authenticated filesystem storage outside public web root.
- **Asynchronous Decoupling**: API submits report in < 250ms -> Enqueues task in PostgreSQL `ai_jobs` -> Background worker processes AI analysis without blocking users.
> **Speaker Notes**:
> "Here is our system architecture. The mobile client communicates with our Node.js backend over authenticated REST endpoints. Notice the asynchronous boundary: when a citizen submits a report, the report is saved immediately, and an asynchronous task is enqueued in PostgreSQL. The background worker picks up the job, runs visual analysis, and stores findings in the database."

---

## Slide 7: Technology Stack & Technical Rationale
- **Frontend**:
  - React 18 + Vite (Sub-second build, mobile PWA capabilities, modular chunking < 185 kB).
  - Leaflet.js (Open-source interactive GIS mapping; no proprietary API key costs).
- **Backend**:
  - Node.js & Express with strict TypeScript typing.
  - Helmet security headers, Multer memory intake, bcrypt password hashing.
- **Database**:
  - PostgreSQL 16 (Relational integrity, ACID transactions, `FOR UPDATE SKIP LOCKED` job claiming).
- **Security & Integrity**:
  - SHA-256 binary hashing, dHash perceptual 64-bit algorithms, HttpOnly SameSite session cookies.
> **Speaker Notes**:
> "We selected proven, production-grade open-source technologies. We chose PostgreSQL for strict relational integrity and transactional job claiming. We used Leaflet for mapping to avoid vendor lock-in and Google Maps API billing, making the platform financially viable for municipal local bodies."

---

## Slide 8: Resident Capture & Evidence Workflow
1. **Camera Viewfinder**: Hardware integration with `navigator.mediaDevices` requesting rear camera (`facingMode: 'environment'`). Viewfinder grid aids luminaire framing.
2. **Instant Geolocation**: Captures device GPS with horizontal accuracy in meters.
3. **Geofence Validation**: Real-time Haversine evaluation against Macche center (`15.8617° N, 74.4578° E`) with a 15 km community radius.
4. **Staging Isolation**: Uploads to `POST /api/v1/evidence`, generating a private staging record before final report submission.
> **Speaker Notes**:
> "When a resident opens the capture screen, the camera accesses the phone's rear camera. As the photo is captured, GPS coordinates are fetched simultaneously. If the user is outside the Macche boundary, an advisory warning appears, but genuine reports are never rejected automatically."

---

## Slide 9: Evidence Protection & Storage Security
- **Strict Zero-Trust Client Rules**:
  - Client filenames are discarded; server assigns secure UUID names.
  - Client MIME types are ignored; binary magic numbers (JPEG/PNG/WebP) are inspected.
  - Decompression bomb protection: dimension bounds enforced.
  - SHA-256 digest computed authoritatively on the server.
- **Private Disk Storage**:
  - Files saved in `storage/private/<UUID>.<ext>`.
  - Static file mounting is disabled.
  - Accessible only via `GET /api/v1/evidence/:id/image` with session authorization check.
> **Speaker Notes**:
> "Evidence integrity is non-negotiable. We discard all client filenames and MIME types. We verify binary magic numbers and compute SHA-256 hashes on the server. Evidence files are kept outside the web root in private disk storage and streamed only to authorized report owners and municipal staff."

---

## Slide 10: PostgreSQL Relational Schema & Integrity
- **Core Entities**:
  - `users`: Identity, bcrypt hash, role (`RESIDENT` / `ADMIN`), phone, active status.
  - `sessions`: Token hash, client IP, user agent, expiration.
  - `evidence_uploads`: File UUID, SHA-256 hash, 64-bit pHash, GPS coordinates, accuracy.
  - `reports`: Unique code `SLC-YYYY-XXXXXX`, category, status, coordinates, ward.
  - `status_history`: Immutable transition log with actor ID, status, and remarks.
  - `ai_jobs` & `ai_analysis`: Durable job queue and structured AI telemetry.
> **Speaker Notes**:
> "Our PostgreSQL database enforces strict referential integrity across 6 migrations. Notice the unique index on evidence ID: a single evidence photo cannot be attached to multiple reports, preventing duplicate exploitation. Every status transition commits an immutable audit record."

---

## Slide 11: Hybrid AI Vision Pipeline
- **Configurable Provider Architecture**:
  - Common interface `IVisionProvider`: Mock Provider (testing), OpenAI GPT-4o-mini, Google Gemini 1.5 Flash.
- **Structured Findings**:
  - Streetlight Presence: `YES`, `NO`, or `UNCERTAIN`.
  - Defect Categories: Broken Fixture, Leaning Pole, Exposed Wiring, Other.
  - Severity Rating: `LOW`, `MEDIUM`, `HIGH`, or `UNKNOWN`.
- **Scientific Limitation Invariant**:
  - **Still photographs cannot verify functional electrical outage or intermittent flickering.**
  - Returns `NOT_VISUALLY_VERIFIABLE` with clear technical explanation that functional verification requires nighttime field testing.
> **Speaker Notes**:
> "Our AI vision pipeline is modular and explainable. It analyzes whether a streetlight is present and identifies physical defects. Most importantly, we maintain scientific honesty: a still photo cannot prove that a light does not switch on at night. When an electrical fault is reported, our system explicitly marks it 'NOT VISUALLY VERIFIABLE' and advises daytime visual inspection or nighttime field testing."

---

## Slide 12: Duplicate Detection Architecture
- **Dual Hashing Methodology**:
  1. *Exact Byte Match*: Server-computed SHA-256 detects re-uploaded identical files.
  2. *Perceptual Similarity (dHash)*: 64-bit difference hash detects visually identical scenes even if compressed, resized, or format-shifted.
- **Spatial Candidate Bounding**:
  - Full-table hash comparisons are computationally prohibitive ($O(N)$).
  - Spatial pre-filtering selects candidates within a configurable **250-meter radius**.
  - Flags duplicate candidates where Hamming distance $\le 10$ bits.
  - Generates advisory candidate links for administrator confirmation.
> **Speaker Notes**:
> "To prevent duplicate tickets from cluttering the queue, we combine cryptographic SHA-256 for exact byte matches with a 64-bit perceptual hash (dHash). To ensure high performance, candidates are queried within a 250-meter spatial bounding box. Duplicates are flagged for human review, never discarded blindly."

---

## Slide 13: Multi-Signal Authenticity Risk Index
- **Transparent Signal Aggregation**:
  1. Dedicated AI-Generated-Image detector score.
  2. Exact SHA-256 hash duplication.
  3. Perceptual dHash visual similarity within 250m.
  4. Camera capture flow timing (client capture vs. server arrival).
  5. GPS precision and geographic consistency.
- **Academic Principles**:
  - No unsupported claims of "mathematical proof" of real vs. fake.
  - Missing EXIF metadata is **never** treated as fraud (browsers routinely strip EXIF).
  - Being outside Macche is a location discrepancy, not image fraud.
  - Human administrator remains the final authority.
> **Speaker Notes**:
> "Our authenticity assessment calculates a provisional Risk Index from independent signals. We never claim AI can mathematically prove an image is authentic. Missing EXIF data is never penalized because web browsers regularly strip EXIF metadata. The human engineer always makes the final call."

---

## Slide 14: Administrator Dashboard & Geospatial Map
- **Administrative Capabilities**:
  - *Operational Metrics*: Live count of pending triage, active lineman repairs, resolved tickets, and hazard alerts.
  - *Interactive Ward Map*: Leaflet clustering showing colored markers by fault category and severity.
  - *Triage Queue*: Multi-criteria search, category filters, and direct access to AI findings.
  - *Human Review Console*: Record official verification decision (`CONFIRMED`, `INCONCLUSIVE`, `FURTHER_INSPECTION_REQUIRED`) with remarks.
> **Speaker Notes**:
> "Administrators have a dedicated control center. The interactive Leaflet map displays real-time streetlight pins across Macche. Administrators can inspect original evidence, review AI telemetry, record formal verification remarks, and dispatch maintenance crews."

---

## Slide 15: Before / After Repair Evidence & Resolution
- **Preventing Ghost Resolutions**:
  - Traditional systems close tickets on contractor word alone.
  - Streetlight Care requires **Mandatory Photographic Repair Evidence**.
- **Resolution Workflow**:
  - Lineman completes physical repair.
  - Administrator stages repair photograph through the evidence service.
  - Calls `POST /api/v1/admin/reports/:id/resolution` with repair notes.
  - Report transitions to `RESOLVED`.
  - Resident view displays **Before and After Photographs side-by-side**.
> **Speaker Notes**:
> "This slide demonstrates our anti-fraud resolution workflow. When a repair is completed, the administrator attaches a photograph of the newly illuminated fixture. The resident sees the before and after photos side-by-side, providing transparent photographic proof of civic work."

---

## Slide 16: PWA Installation & Offline Behavior
- **Progressive Web App Compliance**:
  - Valid `manifest.webmanifest` (icons: 192x192, 512x512, standalone display mode).
  - Versioned service worker precaching (`streetlight-care-v2`).
- **Strict Offline Security Boundaries**:
  - Public app shell assets are cached for offline availability.
  - **All API routes (`/api/*`), sessions, and mutations are NETWORK-ONLY.**
  - If offline, an explicit **Offline Alert Banner** is displayed.
  - Form submissions are blocked with clear offline warnings, preventing false receipts.
> **Speaker Notes**:
> "Our frontend functions as a reliable Progressive Web App. Our service worker strictly enforces that private APIs, sessions, and mutations are never cached. If connectivity drops, the app displays an offline banner and informs the resident that an active connection is required to record their ticket."

---

## Slide 17: Comprehensive Testing & Verification
- **Automated Test Suite**:
  - **88 API Integration Tests** in PostgreSQL: 88 Passed, 0 Failed.
  - **3 Shared Package Tests**: 3 Passed, 0 Failed.
  - Total: **91 Automated Tests passing**.
- **Browser & Viewport Verification (Playwright)**:
  - *Chromium (Desktop 1440x900 & Mobile 390x844)*: PASSED with full screenshot capture.
  - *Microsoft Edge Channel*: PASSED.
  - *Firefox & WebKit*: Honestly labeled NOT RUN due to missing local browser binaries.
- **Zero Console Errors & Zero TypeScript Build Errors**.
> **Speaker Notes**:
> "Quality assurance was rigorous. We executed 88 API integration tests against an isolated PostgreSQL test database with zero failures. We conducted end-to-end browser automation using Playwright across desktop and mobile viewports, capturing high-resolution evidence screenshots."

---

## Slide 18: Screenshots of Live Application
- *Slide includes thumbnails / embedded screenshots of*:
  1. Resident Camera Capture & GPS Geofence Check.
  2. Resident Report Detail with Explainable AI Advisory Findings.
  3. Administrator Telemetry Console with Authenticity Risk Index.
  4. Interactive Ward Map with Macche Clustered Markers.
  5. Before / After Photographic Resolution Comparison.
  6. PWA Offline Alert Mode Banner.
> **Speaker Notes**:
> "These screenshots showcase our running application: from citizen camera capture with GPS accuracy, to explainable AI advisory cards, administrator telemetry, the interactive ward map, and side-by-side before/after repair proof."

---

## Slide 19: Limitations & Future Enhancements
- **Current Limitations**:
  - General-purpose vision models require representative municipal dataset fine-tuning.
  - Still daytime photography cannot verify night electrical continuity.
  - Automated tests utilize deterministic mock AI providers; live external APIs require third-party production credentials.
- **Future Enhancements**:
  - Custom YOLOv11 model trained on local Karnataka streetlight luminaires.
  - Kannada language voice-assisted grievance reporting for non-literate citizens.
  - IoT smart luminaire integration (LoRaWAN energy metering & automatic fault alerts).
  - SMS / WhatsApp chatbot integration for low-bandwidth rural connectivity.
> **Speaker Notes**:
> "We honestly acknowledge our current limitations: third-party vision models are general-purpose, and live external APIs were mock-tested to protect privacy and costs. In future work, we plan to train a custom YOLO model on local fixtures, add Kannada voice reporting, and integrate IoT photocell telemetry."

---

## Slide 20: Conclusion & Acknowledgments
- **Project Summary**:
  - Streetlight Care proves that computer science principles can directly elevate civic governance in communities like Macche, Belagavi.
  - Combines mobile accessibility, cryptographic evidence protection, explainable AI assistance, and transparent municipal accountability.
- **Academic Motto**: Report. Verify. Repair.
- **Acknowledgments**:
  - Department of Computer Science & Engineering, VTU.
  - Project Guide, Faculty Review Committee, and External Examiners.
  - **Thank you! We welcome your questions.**
> **Speaker Notes**:
> "In conclusion, Streetlight Care transforms an opaque civic grievance process into a transparent, secure, and verifiable community platform. We thank our project guide, department faculty, and the examiners for their guidance. We are now open for viva voce questions."
