# Streetlight Care
### AI-Assisted Streetlight Fault Reporting and Monitoring System for Macche, Belagavi
**VTU Community Project for CSE**

> *Report. Verify. Repair.*

---

## 💡 About The Project
**Streetlight Care** is a civic technology platform that empowers the residents of **Macche, Belagavi** to report faulty streetlights using their smartphones with live camera capture and accurate GPS coordinates. Municipal administrators receive an intelligent dashboard featuring automated AI triage, duplicate detection, and multi-signal authenticity risk scoring to expedite field repairs.

---

## 🏗️ Monorepo Structure
```
streetlight-fault-system/
├── apps/
│   ├── api/             # Node.js + Express + TypeScript + PostgreSQL REST API
│   └── web/             # React 18 + Vite + TypeScript Mobile-First PWA
├── packages/
│   └── shared/          # Shared types, Zod schemas, status enums & utilities
├── storage/
│   └── private/         # Secure private storage for uploaded images
├── docs/                # Architecture, database, security, and AI specifications
├── docker-compose.yml   # PostgreSQL container orchestration
└── AGENTS.md            # Project rules & engineering guidelines
```

---

## 🚀 Quick Start

### 1. Prerequisites
- **Node.js**: v20 or v24
- **npm**: v10+
- **Docker** (optional for containerized PostgreSQL)

### 2. Installation
```bash
# Clone the repository
git clone <repo-url>
cd streetlight-fault-system

# Install dependencies across all monorepo packages
npm install
```

### 3. Environment Setup & Database Initialization
```bash
cp .env.example .env

# Apply database migrations to PostgreSQL
npm run db:migrate

# Provision development administrator (requires ADMIN_EMAIL and ADMIN_PASSWORD in .env)
npm run seed:admin
```

### 4. Running the Development Servers
```bash
# Start both API and Web concurrently:
npm run dev

# Or start independently:
npm run dev:api    # Starts Express API at http://localhost:5000
npm run dev:web    # Starts Vite React App at http://localhost:5173
```

---

## 🛡️ Security Highlights
- Strict file validation via binary magic numbers (JPEG/PNG/WebP).
- Uploads are hashed with SHA-256 and stored with random UUID filenames.
- Files reside in private storage and are served only through authenticated routes.
- Zero-trust architecture for client-provided metadata, MIME types, and roles.

---

## 👥 Roles
- **Resident**: PWA access, device camera capture, GPS accuracy tracking, fault reporting, status timeline.
- **Administrator**: Secure login, statistical metrics, map view of Macche streetlights, AI verification telemetry, status history tracking, and repair evidence management.
