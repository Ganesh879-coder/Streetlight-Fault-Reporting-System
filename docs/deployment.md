# Streetlight Care — Deployment Guide

## 1. Local Development Setup

### Prerequisites
- Node.js >= 20.x (Current environment: Node.js v24.19.0)
- npm >= 10.x
- Docker & Docker Compose (Optional for local PostgreSQL)

### Running with Docker Compose (PostgreSQL)
```bash
docker compose up -d postgres
```

### Running Applications
```bash
# Install all dependencies across workspaces
npm install

# Start both API and Web concurrently
npm run dev

# Or start individually:
npm run dev:api    # Starts Express API at http://localhost:5000
npm run dev:web    # Starts Vite React PWA at http://localhost:5173
```

---

## 2. Production Deployment
- **API**: Built to `apps/api/dist` using `npm run build:api`, served via Node.js behind a reverse proxy (Nginx / Caddy) with TLS termination.
- **Web**: Built to `apps/web/dist` via `npm run build:web`, hosted on a static edge CDN or web server with HTTPS (required for PWA camera and geolocation APIs).
- **Database**: Managed PostgreSQL instance (AWS RDS, Supabase, Neon, or containerized PostgreSQL).
