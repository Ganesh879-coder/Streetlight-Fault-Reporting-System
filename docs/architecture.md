# Streetlight Care — Architecture Specification

## 1. System Overview
**Streetlight Care** is an AI-assisted streetlight fault reporting and monitoring platform specifically engineered for the community of **Macche, Belagavi** (VTU Community Project for CSE).

The platform bridges citizen reports and civic administrative action through a secure, mobile-friendly PWA and an administrative management dashboard backed by an AI-assisted verification pipeline.

```
+---------------------------------------------------------------------------------------+
|                                    USERS & CLIENTS                                    |
+-------------------------------------------+-------------------------------------------+
|             Resident Citizen              |           Municipal Administrator         |
|   (Mobile-First PWA, GPS, Live Camera)    |         (Desktop Dashboard & Map)         |
+-------------------------------------------+-------------------------------------------+
                                     │                               │
                                     ▼                               ▼
                      +---------------------------------------------+
                      |         apps/web (React 18 + Vite)          |
                      |   - React Router, Leaflet, PWA Service      |
                      |   - Shared design tokens, Vanilla CSS       |
                      +---------------------------------------------+
                                             │  HTTPS / REST / JSON
                                             ▼
                      +---------------------------------------------+
                      |          apps/api (Node.js + Express)       |
                      |   - TypeScript, Helmet, Rate Limiter        |
                      |   - Zod Validation Middleware               |
                      |   - JWT Authentication & RBAC Guard         |
                      |   - Image Magic-Number & SHA-256 Validator  |
                      +---------------------------------------------+
                            │                 │                 │
                            ▼                 ▼                 ▼
          +-------------------+     +------------------+     +-------------------+
          | PostgreSQL DB     |     | Private Storage  |     | AI Pipeline       |
          | - reports         |     | - storage/private|     | - Detection & Cat |
          | - users           |     | - Authenticated  |     | - Duplicate Hash  |
          | - images          |     |   stream only    |     | - Authenticity    |
          | - ai_analysis     |     +------------------+     |   Risk Engine     |
          | - status_history  |                              +-------------------+
          | - audit_logs      |
          +-------------------+
```

---

## 2. Monorepo Structure

- **`apps/web`**:
  - Progressive Web Application (PWA) built with React 18, Vite, TypeScript, and React Router.
  - Interactive Leaflet maps with custom marker pinpoints for Macche, Belagavi.
  - Device camera access utilizing HTML5 `MediaDevices.getUserMedia` with fallback file capture.
  - Responsive, modern mobile-first UI with dark/light themes and accessible micro-interactions.

- **`apps/api`**:
  - Express server in TypeScript with strict typing.
  - Layered architecture: Controllers -> Services -> Repositories/Database -> Models.
  - Robust error handling, centralized logging, and rate limiting.
  - Streaming endpoints for secure, authenticated image retrieval.

- **`packages/shared`**:
  - Shared domain models, TypeScript interfaces, Zod schemas, status enums, and API response envelopes.
  - Single source of truth for both frontend and backend.

- **`storage/private`**:
  - Secure filesystem location hosting uploaded imagery.
  - Protected from direct public HTTP access. Served only after authorization and validation.

---

## 3. Report Lifecycle State Machine

A report progresses through a rigorous administrative and automated lifecycle:

```
[SUBMITTED]
    │
    ▼
[AI_REVIEW] ──(AI classifies fault, computes duplicate/authenticity risk)──┐
    │                                                                      │
    ▼                                                                      ▼
[PENDING_VERIFICATION] ◄───────────────────────────────────────────────────┘
    │
    ├─────────────► [NEEDS_MORE_INFORMATION] ──► (Citizen updates) ──┐
    │                                                                │
    ├─────────────► [DUPLICATE]                                      │
    │                                                                │
    ├─────────────► [REJECTED]                                       │
    │                                                                │
    ▼                                                                ▼
[VERIFIED] ◄─────────────────────────────────────────────────────────┘
    │
    ▼
[IN_PROGRESS] (Dispatched to field maintenance crew)
    │
    ▼
[RESOLVED] (Repair complete; before/after evidence documented)
```

Every transition generates an immutable record in `status_history`.
