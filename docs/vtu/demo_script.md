# Streetlight Care — VTU Project Demonstration Script
**Project**: AI-Assisted Streetlight Fault Reporting and Monitoring System for Macche, Belagavi  
**Target Audience**: VTU External Examiners, Project Evaluators, Head of Department  
**Duration**: 10 to 12 minutes  
**Prerequisites**: Laptop running PostgreSQL, Node.js API (Port 5000), Vite React Web App (Port 5173).  

---

## 1. System Preparation Checklist (Before Entering Viva Room)

| Component | Command / Verification | Expected Status | Notes |
| :--- | :--- | :--- | :--- |
| **PostgreSQL Database** | Port 5432 active | `CONNECTED` | Contains all 6 applied migrations |
| **API Server** | `npm run dev:api` | Listening on `http://localhost:5000` | Port 5000 ready |
| **Web Frontend** | `npm run dev:web` | Listening on `http://localhost:5173` | Responsive PWA interface |
| **Admin Account** | `npm run seed:admin` | `admin@streetlightcare.in` | Seeded in DB |
| **Sample Test Photos** | Controlled images of streetlight fixtures | Staged in local test folder | Avoid personal photos |
| **Internet Status** | Offline or Local LAN | Fully Operational Locally | Mock AI providers allow 100% offline demo |

---

## 2. Step-by-Step Live Demonstration Walkthrough

### Part 1: Civic Problem Introduction & Architectural Scope (1 Minute)
- **Presenter Action**: Open browser to `http://localhost:5173/` on desktop projector.
- **Presenter Spoken Script**:
  > *"Respected Examiners, this is **Streetlight Care**, an end-to-end civic reporting and monitoring system engineered specifically for Macche, Belagavi as part of our VTU Community Project in Computer Science and Engineering.*
  > *Macche is an industrial-transit suburb where streetlight outages create severe pedestrian hazards, two-wheeler accidents, and safety concerns for women and workers returning from shifts.*
  > *Existing grievance procedures rely on paper logs and verbal complaints, causing multi-week repair delays, duplicate entries, and ghost repair claims.*
  > *Our solution bridges this civic gap through a Mobile-First PWA, PostgreSQL-backed state machine, automated SHA-256 and perceptual hash duplicate detection, explainable AI visual defect analysis, and an audited before/after repair evidence workflow."*

---

### Part 2: Citizen Journey — Mobile Responsive Capture & Submission (3 Minutes)
- **Presenter Action**: Press `F12` in Chrome/Edge, toggle Device Toolbar to **Mobile Viewport (iPhone 14 / Pixel 7: 390 × 844)**.
- **Demonstration Steps**:
  1. Click **Register** or **Login** (`resident@streetlightcare.in`, using the configured account password).
  2. Point out the bottom navigation bar and click the prominent **Camera Action Button** (`/capture`).
  3. Explain the Camera Interface:
     - Prefer rear camera (`facingMode: 'environment'`).
     - Live viewfinder with viewfinder alignment grid and capture button.
     - Fallback file selector for desktop or non-HTTPS environments.
  4. Capture / Select evidence photo of a damaged street luminaire.
  5. Demonstrate **Instant Geolocation Capture**:
     - Coordinates fetched: `15.8617° N, 74.4578° E` (Macche, Belagavi center).
     - Show the **Macche Geofence Indicator**: green badge indicating within the 15 km community radius.
  6. Click **Confirm & Proceed to Report Details**.
  7. Fill out report:
     - Fault Category: **Broken Fixture / Hanging**
     - Description: *"Shattered luminaire casing hanging near Macche Main Cross, dangerous glass hazard."*
     - Landmark: *"Near Macche Bus Stop"*
  8. Click **Submit Report**:
     - Note the instant response (< 250ms).
     - Point out the generated unique tracking code: `SLC-2026-XXXXXX`.
     - Highlight: The HTTP request does not hang waiting for slow AI providers; submission is committed immediately, and AI analysis is queued as a durable background job.

---

### Part 3: Resident Dashboard & Explainable AI Findings (2 Minutes)
- **Presenter Action**: Navigate to **My Reports** (`/reports`) and click on the newly submitted ticket.
- **Presenter Spoken Script**:
  > *"Here, the resident can track their ticket timeline in real-time. The report is initially in **SUBMITTED** status.*
  > *Now notice the **AI Visual Inspection Card**. Our system incorporates an explainable hybrid AI pipeline.*
  > *It displays whether a streetlight is visibly detected, the suggested fault category, and factual observations.*
  > *Crucially, we maintain strict scientific integrity: for electrical outages or intermittent flickering, our system explicitly advises **NOT_VISUALLY_VERIFIABLE**, noting that still daytime photos cannot prove electrical continuity and require a physical technician or nighttime test.*
  > *The resident is clearly reminded that AI findings are advisory suggestions for municipal triage and never substitute for authorized human inspection."*

---

### Part 4: Administrator Management Console & Geospatial Map (3 Minutes)
- **Presenter Action**: Toggle back to Desktop Viewport (1440 × 900) or open an incognito window. Log in as `admin@streetlightcare.in` (using the configured administrator password). In the Technician workflow, log in as `technician@streetlightcare.in` (using the configured technician password).
- **Demonstration Steps**:
  1. **Operational Overview**: Show live triage metrics: Total Reports, Active Repairs, Resolved, Critical Hazards, and Ward SLA indicators.
  2. **Interactive Ward Map**:
     - Click **Interactive Ward Map** tab.
     - Demonstrate Leaflet geospatial clustering across Macche roads.
     - Click on the newly submitted pin: show fault severity marker, coordinates, and quick-link to ticket.
  3. **Triage & Reports Queue**:
     - Click on the new ticket to open the **Admin Inspection Console**.
     - Show **Private Evidence Protection**: The image is streamed via authenticated private storage (`/api/v1/evidence/:id/image`). Raw disk paths are never exposed.
     - Show **Duplicate Detection Panel**: Exact SHA-256 hash match check and 64-bit Perceptual Hash (dHash) hamming distance search within 250-meter radius.
     - Show **Authenticity Risk Index**: Multi-signal risk assessment displaying camera metadata presence, GPS accuracy, capture flow, and duplicate signals.
  4. **Admin Human Review**:
     - Fill in Administrative Review remarks: *"Verified physical casing breakage during morning zone patrol."*
     - Click **Confirm AI Findings**. Notice that the review state is immutably committed to PostgreSQL with admin user ID and timestamp.
  5. **Status Lifecycle Transition**:
     - Click **Update Status**. Transition from `SUBMITTED` -> `PENDING_VERIFICATION` -> `IN_PROGRESS`.
     - Add remark: *"Lineman dispatched with replacement LED luminaire."*

---

### Part 5: Before / After Repair Evidence & Ticket Resolution (2 Minutes)
- **Presenter Action**: Open the Resolution Modal.
- **Demonstration Steps**:
  1. Click **Mark Resolved & Attach Repair Evidence**.
  2. Select photographic evidence of the repaired, working fixture.
  3. Enter resolution notes: *"Replaced 72W LED luminaire fixture. Luminaire aligned and tested operational."*
  4. Submit Resolution:
     - Show the **Before & After Visual Comparison Card** side-by-side in the report detail view.
     - Show the complete immutable **Status History Audit Trail** displaying timestamps, actor roles, previous status, next status, and remarks for every transition.
  5. Switch back to resident window:
     - Refresh resident ticket: show that the citizen immediately sees the ticket status as **RESOLVED** along with the contractor's repair photo, preventing ghost resolutions.

---

### Part 6: PWA Offline Reliability Demonstration (1 Minute)
- **Presenter Action**: Open Chrome DevTools -> **Network Tab** -> Check **Offline**.
- **Demonstration Steps**:
  1. Show that the **Offline Alert Banner** immediately appears:
     > *"Offline Mode: Server is unreachable. Submitting reports, uploading photos, and status updates require an internet connection."*
  2. Click **Submit Report**: Explain that the UI safely blocks offline mutation rather than generating fake success receipts.
  3. Uncheck **Offline**: The banner disappears instantly, and normal live operation resumes.

---

### Part 7: Summary & Viva Conclusion (1 Minute)
- **Presenter Concluding Statement**:
  > *"To summarize, Streetlight Care delivers a robust, secure, and transparent community infrastructure platform. Every transition creates an immutable audit record in PostgreSQL, private evidence images are safeguarded, duplicate submissions are eliminated, and AI assists triage without replacing human authority.*
  > *We are now ready for your questions."*
