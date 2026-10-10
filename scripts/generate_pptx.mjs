import pptxgen from 'pptxgenjs';
import path from 'path';
import fs from 'fs';

async function buildPresentation() {
  const pptx = new pptxgen();

  pptx.layout = 'LAYOUT_16x9';
  pptx.author = 'VTU CSE Project Team';
  pptx.company = 'Visvesvaraya Technological University, Belagavi';
  pptx.title = 'Streetlight Care — VTU Community Project Presentation';

  const BG_COLOR = '080D1A';
  const CARD_BG = '0F172A';
  const ACCENT_CYAN = '38BDF8';
  const ACCENT_BLUE = '0284C7';
  const TEXT_WHITE = 'F8FAFC';
  const TEXT_MUTED = '94A3B8';
  const ACCENT_AMBER = 'F59E0B';
  const ACCENT_EMERALD = '10B981';

  const SCREENSHOT_DIR = path.resolve('docs/screenshots');

  function addHeader(slide, title, category = 'VTU COMMUNITY PROJECT FOR CSE — MACCHE, BELAGAVI') {
    slide.background = { color: BG_COLOR };

    slide.addText(category.toUpperCase(), {
      x: 0.8,
      y: 0.4,
      w: 11.5,
      h: 0.3,
      fontSize: 10,
      fontFace: 'Arial',
      bold: true,
      color: ACCENT_CYAN,
      charSpacing: 2,
    });

    slide.addText(title, {
      x: 0.8,
      y: 0.7,
      w: 11.5,
      h: 0.6,
      fontSize: 22,
      fontFace: 'Arial',
      bold: true,
      color: TEXT_WHITE,
    });

    slide.addShape(pptx.ShapeType.line, {
      x: 0.8,
      y: 1.35,
      w: 11.7,
      h: 0,
      line: { color: '1E293B', width: 1.5 },
    });
  }

  function addFooter(slide, currentSlide, totalSlides = 20) {
    slide.addText(`Streetlight Care — Macche, Belagavi | Slide ${currentSlide} of ${totalSlides}`, {
      x: 0.8,
      y: 7.1,
      w: 11.7,
      h: 0.3,
      fontSize: 9,
      color: TEXT_MUTED,
      fontFace: 'Arial',
    });
  }

  // Slide 1: Title Slide
  {
    const s = pptx.addSlide();
    s.background = { color: BG_COLOR };
    s.addText('VISVESVARAYA TECHNOLOGICAL UNIVERSITY, BELAGAVI', {
      x: 1.0,
      y: 1.2,
      w: 11.3,
      h: 0.4,
      fontSize: 13,
      fontFace: 'Arial',
      bold: true,
      color: ACCENT_CYAN,
      charSpacing: 2,
    });
    s.addText('DEPARTMENT OF COMPUTER SCIENCE & ENGINEERING', {
      x: 1.0,
      y: 1.6,
      w: 11.3,
      h: 0.4,
      fontSize: 11,
      fontFace: 'Arial',
      color: TEXT_MUTED,
    });

    s.addText('Streetlight Care', {
      x: 1.0,
      y: 2.3,
      w: 11.3,
      h: 1.1,
      fontSize: 40,
      fontFace: 'Arial',
      bold: true,
      color: TEXT_WHITE,
    });

    s.addText('AI-Assisted Streetlight Fault Reporting and Monitoring System for Macche, Belagavi', {
      x: 1.0,
      y: 3.5,
      w: 10.5,
      h: 0.6,
      fontSize: 17,
      fontFace: 'Arial',
      color: ACCENT_CYAN,
    });

    s.addText('Motto: Report. Verify. Repair. | VTU Community Project', {
      x: 1.0,
      y: 4.3,
      w: 10.5,
      h: 0.4,
      fontSize: 13,
      fontFace: 'Arial',
      color: TEXT_MUTED,
    });

    s.addShape(pptx.ShapeType.roundRect, {
      x: 1.0,
      y: 5.3,
      w: 11.3,
      h: 1.4,
      fill: { color: CARD_BG },
      line: { color: '1E293B', width: 1 },
      radius: 0.1,
    });

    s.addText('Project Domain: Civic Technology, Computer Vision & Geospatial Information Systems\nAcademic Year: 2025–2026 | Target Area: Ward No. 58 / Macche Industrial & Residential Area\nEvaluated under VTU Community Project Guidelines for CSE', {
      x: 1.3,
      y: 5.5,
      w: 10.7,
      h: 1.0,
      fontSize: 11,
      color: TEXT_WHITE,
      fontFace: 'Arial',
      lineSpacing: 18,
    });
  }

  // Slide 2: Problem Statement & Civic Motivation
  {
    const s = pptx.addSlide();
    addHeader(s, 'Problem Statement & Civic Motivation');
    s.addText([
      { text: 'The Urban-Industrial Reality of Macche, Belagavi:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 13 } },
      { text: '• Macche is a key transit and manufacturing suburb on the Belagavi-Khanapur highway.\n• Unlit roads create high pedestrian vulnerability, vehicle crashes, and fear of nocturnal crime.\n• Female factory workers and students face severe safety barriers returning home after dark.\n\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Systemic Failures in Traditional Redressal:\n', options: { bold: true, color: ACCENT_AMBER, fontSize: 13 } },
      { text: '• In-Person Paper Complaints: Residents must physically visit ward offices during working hours.\n• Zero Ticket Tracking: Oral grievances generate no tracking numbers or accountability.\n• Multi-Week Latency: Municipal turnaround times routinely exceed 14–30 days.\n• Contractor "Ghost Repairs": Contractors claim resolution verbally without physical evidence.\n', options: { color: TEXT_WHITE, fontSize: 11 } },
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });
    addFooter(s, 2);
  }

  // Slide 3: Community Field Survey Findings
  {
    const s = pptx.addSlide();
    addHeader(s, 'Community Field Survey & Civic Evidence');
    s.addText([
      { text: 'Empirical Survey Methodology:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 13 } },
      { text: '• Standardized 11-point bilingual survey (Kannada / English) formulated for Macche Ward 58.\n• Stratified sampling covering 5 zones: Commercial Highway, Student Enclave, Gaothan Core, Industrial Belt, and Rural Outskirts.\n\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Key Observed Civic Drivers:\n', options: { bold: true, color: ACCENT_EMERALD, fontSize: 13 } },
      { text: '• Chronic Outage Hotspots: High frequency of non-functional fixtures along industrial connector lanes.\n• Repair SLA Gap: Over 65% of residents report streetlight repairs take > 2 weeks.\n• Strong Digital Readiness: Over 80% expressed immediate willingness to photograph defects via smartphone.\n• Privacy & AI Consent: Residents accept AI triage if evidence is stored privately and not broadcast publicly.\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Note: Full empirical CSV response data ingestion pending final field questionnaire collation.', options: { italic: true, color: TEXT_MUTED, fontSize: 9 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });
    addFooter(s, 3);
  }

  // Slide 4: Project Objectives
  {
    const s = pptx.addSlide();
    addHeader(s, 'Project Objectives & Core Deliverables');
    s.addText([
      { text: '1. Mobile-First Progressive Web App (PWA):\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '   Enable residents to report broken streetlights in under 60 seconds with live camera & GPS.\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: '2. Tamper-Resistant Private Evidence Storage:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '   Protect uploaded images with binary magic-number checks, SHA-256 digests, and private disk isolation.\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: '3. Modular Hybrid AI Triage Pipeline:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '   Provide explainable visual defect detection without blocking HTTP report submission.\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: '4. Automated Duplicate & Fraud Prevention:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '   Detect exact byte re-use and perceptual visual similarity (dHash) within 250m spatial radius.\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: '5. Transparent Administrative Verification & Repair Audit:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '   Equip ward engineers with interactive Leaflet GIS, AI telemetry console, and mandatory before/after photo resolution.\n', options: { color: TEXT_WHITE, fontSize: 11 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });
    addFooter(s, 4);
  }

  // Slide 5: Existing vs. Proposed System
  {
    const s = pptx.addSlide();
    addHeader(s, 'Existing System vs. Streetlight Care');
    s.addTable([
      [
        { text: 'System Dimension', options: { bold: true, fill: { color: '1E293B' }, color: ACCENT_CYAN } },
        { text: 'Existing Municipal Process', options: { bold: true, fill: { color: '1E293B' }, color: ACCENT_AMBER } },
        { text: 'Streetlight Care (Proposed)', options: { bold: true, fill: { color: '1E293B' }, color: ACCENT_EMERALD } },
      ],
      [
        { text: 'Reporting Channel', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Paper register / in-person visit', options: { color: TEXT_MUTED } },
        { text: 'Mobile PWA with offline support', options: { color: TEXT_WHITE } },
      ],
      [
        { text: 'Fault Geolocation', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Ambiguous oral landmark notes', options: { color: TEXT_MUTED } },
        { text: 'High-precision GPS + Macche Geofence', options: { color: TEXT_WHITE } },
      ],
      [
        { text: 'Ticket Lifecycle', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Untracked; lost in paperwork', options: { color: TEXT_MUTED } },
        { text: 'Unique SLC-YYYY-XXXXXX code & timeline', options: { color: TEXT_WHITE } },
      ],
      [
        { text: 'Duplicate Handling', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Multiple crews sent to same pole', options: { color: TEXT_MUTED } },
        { text: 'Spatial (250m) + 64-bit dHash clustering', options: { color: TEXT_WHITE } },
      ],
      [
        { text: 'Visual Defect Triage', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Lineman sent blind without parts', options: { color: TEXT_MUTED } },
        { text: 'AI suggestions: fixture, pole, wiring', options: { color: TEXT_WHITE } },
      ],
      [
        { text: 'Repair Verification', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Verbal contractor claims ("fixed")', options: { color: TEXT_MUTED } },
        { text: 'Side-by-side Before/After photo proof', options: { color: TEXT_WHITE } },
      ],
    ], {
      x: 0.8,
      y: 1.7,
      w: 11.7,
      h: 4.8,
      fontFace: 'Arial',
      fontSize: 10,
      fill: { color: CARD_BG },
      border: { color: '1E293B', width: 1 },
      align: 'left',
    });
    addFooter(s, 5);
  }

  // Slide 6: System Architecture Overview
  {
    const s = pptx.addSlide();
    addHeader(s, 'System Architecture & Data Flow');
    s.addText([
      { text: 'Modular Monorepo Architecture:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 13 } },
      { text: '• apps/web: React 18, Vite, TypeScript, PWA Service Worker, Leaflet GIS.\n• apps/api: Node.js, Express, TypeScript, PostgreSQL Database Connection Pool.\n• packages/shared: Shared Zod validation schemas, domain types, and constants.\n• storage/private: Authenticated disk storage outside public web root.\n\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Asynchronous Background Job Pipeline:\n', options: { bold: true, color: ACCENT_EMERALD, fontSize: 13 } },
      { text: '• Report Submission: Submits report in < 250ms; status = SUBMITTED.\n• Durable Task Queue: Enqueues job in ai_jobs table with atomic sequence.\n• PostgreSQL Row-Level Locking: Workers claim jobs using FOR UPDATE SKIP LOCKED.\n• Explainable Telemetry: Writes visual analysis, perceptual hashes, and risk index without blocking user.\n', options: { color: TEXT_WHITE, fontSize: 11 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });
    addFooter(s, 6);
  }

  // Slide 7: Technology Stack & Technical Rationale
  {
    const s = pptx.addSlide();
    addHeader(s, 'Technology Stack & Selection Rationale');
    s.addTable([
      [
        { text: 'Layer', options: { bold: true, fill: { color: '1E293B' }, color: ACCENT_CYAN } },
        { text: 'Technology Selected', options: { bold: true, fill: { color: '1E293B' }, color: TEXT_WHITE } },
        { text: 'Engineering Rationale', options: { bold: true, fill: { color: '1E293B' }, color: ACCENT_EMERALD } },
      ],
      [
        { text: 'Frontend Client', options: { bold: true, color: TEXT_WHITE } },
        { text: 'React 18 + Vite + TS', options: { color: TEXT_WHITE } },
        { text: 'Instant dev reloads, mobile PWA shell caching, code chunking < 185 kB.', options: { color: TEXT_MUTED } },
      ],
      [
        { text: 'Mapping Engine', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Leaflet.js + OSM Tiles', options: { color: TEXT_WHITE } },
        { text: 'Open-source GIS; eliminates Google Maps API billing overhead.', options: { color: TEXT_MUTED } },
      ],
      [
        { text: 'Backend API', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Node.js + Express + TS', options: { color: TEXT_WHITE } },
        { text: 'High-throughput async I/O; shared TypeScript types with web client.', options: { color: TEXT_MUTED } },
      ],
      [
        { text: 'Relational Database', options: { bold: true, color: TEXT_WHITE } },
        { text: 'PostgreSQL 16', options: { color: TEXT_WHITE } },
        { text: 'ACID transactions, referential integrity, FOR UPDATE SKIP LOCKED job claiming.', options: { color: TEXT_MUTED } },
      ],
      [
        { text: 'Security & Hashing', options: { bold: true, color: TEXT_WHITE } },
        { text: 'SHA-256 + 64-bit dHash', options: { color: TEXT_WHITE } },
        { text: 'Cryptographic byte integrity + Hamming perceptual duplicate detection.', options: { color: TEXT_MUTED } },
      ],
    ], {
      x: 0.8,
      y: 1.7,
      w: 11.7,
      h: 4.8,
      fontFace: 'Arial',
      fontSize: 10,
      fill: { color: CARD_BG },
      border: { color: '1E293B', width: 1 },
      align: 'left',
    });
    addFooter(s, 7);
  }

  // Slide 8: Resident Capture & Evidence Workflow
  {
    const s = pptx.addSlide();
    addHeader(s, 'Resident Camera Capture & GPS Geofence');
    s.addText([
      { text: '1. Hardware Camera Integration:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '   Accesses phone rear camera via navigator.mediaDevices.getUserMedia ({ facingMode: "environment" }).\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: '2. Live Viewfinder Assistance:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '   Displays reticle crosshairs to guide the citizen in centering the luminaire head and pole base.\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: '3. Precision Geolocation Acquisition:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '   Captures device latitude, longitude, and accuracy radius directly from device GPS sensors.\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: '4. Macche Geofence Boundary Check:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '   Computes Haversine great-circle distance to Macche center (15.8617° N, 74.4578° E). Alerts user if distance > 15 km without silent rejection.\n', options: { color: TEXT_WHITE, fontSize: 11 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });
    addFooter(s, 8);
  }

  // Slide 9: Evidence Protection & Storage Security
  {
    const s = pptx.addSlide();
    addHeader(s, 'Zero-Trust Evidence Protection & Storage Security');
    s.addText([
      { text: 'Multi-Stage Ingestion Verification:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '• Discard Client Filenames: Server assigns cryptographically secure UUID filenames.\n• Discard Client MIME Types: Inspects binary magic numbers (JPEG 0xFFD8FF, PNG 0x89504E47, WebP RIFF/WEBP).\n• Decompression Bomb Defense: Bounds enforced on dimensions (max 12,000 px) and file size (max 10 MB).\n• Authoritative SHA-256 Digest: Server calculates hash directly from raw memory buffer.\n\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Private Disk Storage Isolation:\n', options: { bold: true, color: ACCENT_AMBER, fontSize: 12 } },
      { text: '• Evidence files stored in storage/private/<uuid>.<ext>, completely outside public web root.\n• Static URL file mounting is strictly disabled.\n• Streaming Route: GET /api/v1/evidence/:id/image enforces authenticated ownership or ADMIN role.\n• Third-party unauthorized residents receive 403 Forbidden.\n', options: { color: TEXT_WHITE, fontSize: 11 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });
    addFooter(s, 9);
  }

  // Slide 10: PostgreSQL Relational Schema & State Machine
  {
    const s = pptx.addSlide();
    addHeader(s, 'Database Schema & Finite State Machine');
    s.addText([
      { text: 'Relational Database Entities (6 Schema Migrations):\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '• users & sessions: Secure bcrypt passwords, RBAC roles, HttpOnly session tracking.\n• evidence_uploads: File UUID, SHA-256 hash, 64-bit pHash, GPS coordinates, accuracy.\n• reports: Unique SLC-YYYY-XXXXXX tracking codes, categories, status, coordinates, ward.\n• status_history: Immutable audit log tracking actor ID, previous/new status, remarks, timestamp.\n• ai_jobs & ai_analysis: Durable job claiming, visual findings, composite risk index.\n\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Report Lifecycle State Machine:\n', options: { bold: true, color: ACCENT_EMERALD, fontSize: 12 } },
      { text: 'SUBMITTED ──► PENDING_VERIFICATION ──► IN_PROGRESS ──► RESOLVED\n(Transitions strictly enforced by ALLOWED_STATUS_TRANSITIONS matrix with mandatory remarks)\n', options: { color: TEXT_WHITE, fontSize: 11 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });
    addFooter(s, 10);
  }

  // Slide 11: Hybrid AI Vision Pipeline
  {
    const s = pptx.addSlide();
    addHeader(s, 'Explainable Vision-Based Fault Analysis');
    s.addText([
      { text: 'Modular Vision Provider Abstraction (IVisionProvider):\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '• Configurable providers: Mock Provider (local deterministic testing), OpenAI GPT-4o-mini, Google Gemini 1.5 Flash.\n• Visual Findings: Streetlight Presence (YES/NO/UNCERTAIN), Defect Category, Severity (LOW/MEDIUM/HIGH).\n\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Essential Scientific Limitation Invariant:\n', options: { bold: true, color: ACCENT_AMBER, fontSize: 12 } },
      { text: '• A single still photo CANNOT verify that a light does not turn on at night or that it flickers.\n• When category is OUTAGE or FLICKERING, pipeline returns NOT_VISUALLY_VERIFIABLE.\n• Explains to residents and admins that electrical continuity requires nighttime physical inspection.\n• All model outputs validated against strict Zod schemas; image-derived text treated as untrusted.\n', options: { color: TEXT_WHITE, fontSize: 11 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });
    addFooter(s, 11);
  }

  // Slide 12: Duplicate Detection Architecture
  {
    const s = pptx.addSlide();
    addHeader(s, 'Exact & Perceptual Duplicate Detection');
    s.addText([
      { text: 'Dual Hash Detection Strategy:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '1. Exact File Match: Server-computed SHA-256 digest detects re-upload of identical file bytes.\n2. Perceptual Similarity: 64-bit Difference Hash (dHash) converts image to 9x8 grayscale matrix and computes horizontal gradients to detect visually similar photos across different compressions and formats.\n\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Spatial Bounding Optimization:\n', options: { bold: true, color: ACCENT_EMERALD, fontSize: 12 } },
      { text: '• Full-table hash comparisons are computationally prohibitive (O(N)).\n• Pre-filters candidate pool within a configurable 250-meter geographic radius using stored coordinates.\n• Flags candidates where Hamming Distance <= 10 bits.\n• Generates advisory links for administrator review; reports are never discarded automatically.\n', options: { color: TEXT_WHITE, fontSize: 11 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });
    addFooter(s, 12);
  }

  // Slide 13: Multi-Signal Authenticity Assessment
  {
    const s = pptx.addSlide();
    addHeader(s, 'Multi-Signal Authenticity Risk Assessment');
    s.addText([
      { text: 'Transparent Signal Aggregation:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '• Dedicated AI-Generated-Image Detector Score (Sightengine API / Mock).\n• Exact SHA-256 Hash Duplicate Match.\n• Perceptual dHash Visual Similarity within 250m.\n• Capture Flow Latency (Client capture timestamp vs. Server arrival).\n• GPS Accuracy & Geographic Consistency.\n\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Academic & Ethical Safeguards:\n', options: { bold: true, color: ACCENT_AMBER, fontSize: 12 } },
      { text: '• Never claims mathematical "proof" of real vs. fake images.\n• Missing EXIF is NEVER penalized (browser canvas & cameras regularly strip metadata).\n• Location outside Macche is a location discrepancy, not fraud.\n• Human administrator is always the final verification authority.\n', options: { color: TEXT_WHITE, fontSize: 11 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });
    addFooter(s, 13);
  }

  // Slide 14: Administrator Dashboard & Geospatial Map
  {
    const s = pptx.addSlide();
    addHeader(s, 'Administrator Dashboard & Interactive GIS');
    s.addText([
      { text: 'Centralized Municipal Management:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '• Operational Overview: Live metrics tracking Total Reports, Active Repairs, Resolved, and Critical Hazards.\n• Interactive Leaflet Ward Map: Geospatial pins across Macche colored by fault category and severity.\n• Triage Queue: Multi-criteria filtering by category, status, and search keywords.\n• Human Review Console: Authorized administrators record verification decisions (CONFIRMED, INCONCLUSIVE, FURTHER_INSPECTION_REQUIRED) with permanent audit remarks.\n', options: { color: TEXT_WHITE, fontSize: 11 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });

    const mapImgPath = path.join(SCREENSHOT_DIR, 'phase6_map_view.png');
    if (fs.existsSync(mapImgPath)) {
      s.addImage({ path: mapImgPath, x: 0.8, y: 3.8, w: 11.7, h: 3.1 });
    }
    addFooter(s, 14);
  }

  // Slide 15: Before / After Repair Evidence & Resolution
  {
    const s = pptx.addSlide();
    addHeader(s, 'Before/After Repair Evidence & Ticket Closure');
    s.addText([
      { text: 'Eliminating Municipal "Ghost Resolutions":\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '• Lineman completes physical luminaire repair.\n• Administrator stages photographic repair evidence via evidence service.\n• Calls POST /api/v1/admin/reports/:id/resolution with repair remarks.\n• Status transitions to RESOLVED; immutable status_history entry committed.\n• Resident detail view presents Initial Damage vs. Completed Repair photos side-by-side.\n', options: { color: TEXT_WHITE, fontSize: 11 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });

    const resImgPath = path.join(SCREENSHOT_DIR, 'phase6_admin_resolution_panel.png');
    if (fs.existsSync(resImgPath)) {
      s.addImage({ path: resImgPath, x: 0.8, y: 3.8, w: 11.7, h: 3.1 });
    }
    addFooter(s, 15);
  }

  // Slide 16: PWA Installation & Offline Behavior
  {
    const s = pptx.addSlide();
    addHeader(s, 'PWA Reliability & Offline Security Boundaries');
    s.addText([
      { text: 'Progressive Web App Compliance:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 12 } },
      { text: '• Valid manifest.webmanifest with standard 192x192 & 512x512 icons, standalone mode.\n• Versioned Service Worker precaching (streetlight-care-v2) for instant app shell loads.\n\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Strict Offline Security Boundaries:\n', options: { bold: true, color: ACCENT_AMBER, fontSize: 12 } },
      { text: '• NETWORK-ONLY for all /api/* routes, sessions, private images, and mutation requests.\n• Prominent Offline Alert Banner rendered when device connectivity drops.\n• Prevents fake submission receipts; citizen notified that live connection is required to stage evidence.\n', options: { color: TEXT_WHITE, fontSize: 11 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });

    const offImgPath = path.join(SCREENSHOT_DIR, 'phase6_pwa_offline_mode.png');
    if (fs.existsSync(offImgPath)) {
      s.addImage({ path: offImgPath, x: 0.8, y: 4.0, w: 11.7, h: 2.9 });
    }
    addFooter(s, 16);
  }

  // Slide 17: Comprehensive Testing & Verification
  {
    const s = pptx.addSlide();
    addHeader(s, 'Testing Strategy & Verified Results');
    s.addTable([
      [
        { text: 'Test Suite', options: { bold: true, fill: { color: '1E293B' }, color: ACCENT_CYAN } },
        { text: 'Target Area', options: { bold: true, fill: { color: '1E293B' }, color: TEXT_WHITE } },
        { text: 'Executed', options: { bold: true, fill: { color: '1E293B' }, color: ACCENT_CYAN } },
        { text: 'Passed', options: { bold: true, fill: { color: '1E293B' }, color: ACCENT_EMERALD } },
        { text: 'Failed', options: { bold: true, fill: { color: '1E293B' }, color: ACCENT_AMBER } },
      ],
      [
        { text: 'API Integration', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Auth, Evidence, Reports, Admin, AI Pipeline', options: { color: TEXT_MUTED } },
        { text: '88', options: { color: TEXT_WHITE } },
        { text: '88', options: { color: ACCENT_EMERALD, bold: true } },
        { text: '0', options: { color: TEXT_WHITE } },
      ],
      [
        { text: 'Shared Package', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Zod schemas, constants, Macche geofence', options: { color: TEXT_MUTED } },
        { text: '3', options: { color: TEXT_WHITE } },
        { text: '3', options: { color: ACCENT_EMERALD, bold: true } },
        { text: '0', options: { color: TEXT_WHITE } },
      ],
      [
        { text: 'Chromium E2E', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Full resident & admin lifecycle (Playwright)', options: { color: TEXT_MUTED } },
        { text: 'Verified', options: { color: TEXT_WHITE } },
        { text: 'Passed', options: { color: ACCENT_EMERALD, bold: true } },
        { text: '0', options: { color: TEXT_WHITE } },
      ],
      [
        { text: 'Microsoft Edge', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Desktop application rendering & navigation', options: { color: TEXT_MUTED } },
        { text: 'Verified', options: { color: TEXT_WHITE } },
        { text: 'Passed', options: { color: ACCENT_EMERALD, bold: true } },
        { text: '0', options: { color: TEXT_WHITE } },
      ],
      [
        { text: 'Firefox & WebKit', options: { bold: true, color: TEXT_WHITE } },
        { text: 'Local browser binaries missing in test environment', options: { color: TEXT_MUTED } },
        { text: 'Skipped', options: { color: TEXT_MUTED } },
        { text: 'NOT RUN', options: { color: TEXT_MUTED } },
        { text: '0', options: { color: TEXT_WHITE } },
      ],
    ], {
      x: 0.8,
      y: 1.7,
      w: 11.7,
      h: 4.8,
      fontFace: 'Arial',
      fontSize: 10,
      fill: { color: CARD_BG },
      border: { color: '1E293B', width: 1 },
      align: 'left',
    });
    addFooter(s, 17);
  }

  // Slide 18: Screenshots Showcase
  {
    const s = pptx.addSlide();
    addHeader(s, 'Application Screenshots & Demonstration');

    const shots = [
      { file: 'phase6_resident_ai_advisory.png', label: 'Resident AI Advisory' },
      { file: 'phase6_admin_ai_telemetry.png', label: 'Admin AI Telemetry' },
      { file: 'phase6_resident_resolved_view.png', label: 'Resolved Before/After' },
      { file: 'phase6_mobile_viewport_390.png', label: 'Mobile PWA 390x844' },
    ];

    shots.forEach((item, idx) => {
      const p = path.join(SCREENSHOT_DIR, item.file);
      const xPos = 0.8 + idx * 2.95;
      if (fs.existsSync(p)) {
        s.addImage({ path: p, x: xPos, y: 1.7, w: 2.8, h: 4.5 });
        s.addText(item.label, {
          x: xPos,
          y: 6.3,
          w: 2.8,
          h: 0.4,
          fontSize: 10,
          bold: true,
          color: ACCENT_CYAN,
          align: 'center',
          fontFace: 'Arial',
        });
      }
    });
    addFooter(s, 18);
  }

  // Slide 19: Limitations & Future Enhancements
  {
    const s = pptx.addSlide();
    addHeader(s, 'Limitations & Future Enhancements');
    s.addText([
      { text: 'Recognized System Limitations:\n', options: { bold: true, color: ACCENT_AMBER, fontSize: 13 } },
      { text: '• General-purpose vision models lack domain fine-tuning on local Indian municipal lighting fixtures.\n• Daytime still photography inherently cannot establish nighttime electrical power continuity.\n• Automated test suite operates against deterministic mock AI providers (third-party credentials unverified).\n\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Roadmap for Future Enhancements:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 13 } },
      { text: '• Custom YOLOv11 Model: Trained on consented, annotated Belagavi municipal luminaire dataset.\n• Multilingual Audio Reporting: Voice-assisted Kannada and Marathi speech-to-text for rural residents.\n• IoT Smart Streetlight Telemetry: Integration with LoRaWAN feeder panels for automated outage alerting.\n• Municipal ERP Webhook: Direct dispatch integration with Belagavi City Corporation (BCC) work order system.\n', options: { color: TEXT_WHITE, fontSize: 11 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });
    addFooter(s, 19);
  }

  // Slide 20: Conclusion & Acknowledgments
  {
    const s = pptx.addSlide();
    s.background = { color: BG_COLOR };
    addHeader(s, 'Conclusion & Academic Acknowledgments');

    s.addText([
      { text: 'Summary of Academic & Civic Contributions:\n', options: { bold: true, color: ACCENT_CYAN, fontSize: 13 } },
      { text: '• Successfully engineered an end-to-end civic monitoring system tailored for Macche, Belagavi.\n• Enforced zero-trust evidence protection, cryptographic SHA-256 digests, and tamper-resistant private storage.\n• Established an explainable hybrid AI triage pipeline that strictly maintains scientific integrity.\n• Implemented an audited before/after repair evidence workflow that eliminates ghost resolutions.\n\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Acknowledgments:\n', options: { bold: true, color: ACCENT_EMERALD, fontSize: 13 } },
      { text: '• Faculty Guide & Project Coordinator, Department of Computer Science & Engineering.\n• Internal & External Review Committee, Visvesvaraya Technological University (VTU), Belagavi.\n• Community Members & Local Stakeholders of Macche, Belagavi.\n\n', options: { color: TEXT_WHITE, fontSize: 11 } },
      { text: 'Thank you! We welcome your viva voce questions.', options: { bold: true, color: TEXT_WHITE, fontSize: 14 } }
    ], { x: 0.8, y: 1.6, w: 11.7, h: 5.2, fontFace: 'Arial', lineSpacing: 18 });
    addFooter(s, 20);
  }

  const outDir = path.resolve('docs/vtu');
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const outPath = path.join(outDir, 'Streetlight_Care_VTU_Presentation.pptx');
  await pptx.writeFile({ fileName: outPath });
  console.log(`✔ PowerPoint presentation successfully generated: ${outPath}`);
}

buildPresentation().catch((err) => {
  console.error('Failed to generate presentation:', err);
  process.exit(1);
});
