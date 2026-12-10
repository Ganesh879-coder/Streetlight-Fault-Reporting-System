# Phase 8 — Free-Tier Cloud Deployment Checklist

**Prerequisites:** Phase 7 verified cleanly (`188 / 188` checks passed; all three production builds exited `0`). Follow these steps to deploy the complete zero-cost (`$0/mo`) stack on **Vercel Hobby + Render Free + Supabase Free**.

---

## 1. Zero-Cost Architecture & Tradeoffs

| Service | Tier | Cost | Tradeoffs / Upgrade Path |
|---|---|---|---|
| **Vercel Hobby** | Frontend SPA + `/api/*` rewrite | **$0/mo** | Civic/academic use; avoids third-party cookie blockage via same-origin proxy. Optional Pro (`$20/mo`) for commercial teams. |
| **Render Free (`type: web`)** | Express API (`streetlight-care-api`) | **$0/mo** | `512 MB` RAM, sleeps after 15m idle (~30–60s cold start). Optional Starter (`$7/mo`) removes sleep. |
| **Render Free (`type: web`, Docker)** | Python ONNX AI (`streetlight-care-ai`) | **$0/mo** | `512 MB` RAM (peak measured **209.25 MB** vs 512 MB limit), sleeps after 15m idle (~30–60s cold start); Express degrades safely to `ANALYSIS_UNAVAILABLE` during wakeup. Because `type: pserv` is paid-only, `type: web` enforces `AI_SERVICE_SHARED_SECRET` + HTTPS. |
| **Supabase Free** | PostgreSQL + Private Storage | **$0/mo** | `500 MB` DB, `1 GB` private bucket; pauses after 7 days inactivity. Optional Pro (`$25/mo`) eliminates pause. |

---

## 2. Step-by-Step Provisioning Checklist

### Step A — Model Artifact Distribution (`MODEL_ARTIFACT_BASE_URL`)
1. Confirm model redistribution terms permit hosting pre-exported weights: both models derive from PyTorch/TorchVision under **BSD-3-Clause** (`coco_labels.json` taxonomy under **CC-BY-4.0**). Do **not** upload private evidence or raw datasets.
2. Host the two SHA-256-verified `.onnx` files (`apps/ai-service/scripts/prepare_models.py`) at an HTTPS release URL (e.g., GitHub Release assets for the repo tag):
   - `mobilenet_v3_small_imagenet.onnx` (`10,181,054` bytes, SHA-256 `f0286da6e086f7a77fe4f7cd0307d4f794bdcbef9fcca2da23e7e5b701aba664`)
   - `ssdlite320_mobilenet_v3_large_coco.onnx` (`14,139,266` bytes, SHA-256 `b81a3ee2351326d4a46b47ab1c361d332fbf064e57290902a14ab7adfb7638ca`)
3. Set Render Docker build arg `MODEL_ARTIFACT_BASE_URL=<release_base_url>` on `streetlight-care-ai` (`apps/ai-service/Dockerfile` embeds and verifies SHA-256 checksums via `verify_models.py` at image build time, avoiding runtime downloads).
4. **Pending Phase 8 Check:** Verify the actual Linux container build & inference health check on Render because `docker` is not installed on the local Windows build host.

### Step B — Supabase PostgreSQL & Private Bucket
1. Create a Supabase Free project and copy the **Session Pooler (`port 5432`)** connection URL (`DATABASE_URL`).
2. Run Migrations `001`–`012` against the Supabase database:
   ```powershell
   $env:DATABASE_URL="postgresql://..."
   $env:DB_SSL="true"
   npm --prefix apps/api run migrate
   ```
3. Seed the administrator account (`npm --prefix apps/api run seed:admin` with `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`).
4. In Supabase Storage, create bucket `private-evidence` with **`Public bucket = OFF` (`public = false`)**.
5. Record `SUPABASE_URL` and server-only `SUPABASE_SERVICE_ROLE_KEY`. Do **not** upload local test PII/evidence archives to the cloud project.

### Step C — Render Free Web Services (`render.yaml`)
1. Import [render.yaml](file:///C:/streetlight-fault-system/render.yaml) on Render (`plan: free` for both `streetlight-care-api` and `streetlight-care-ai`).
2. Generate two random `>= 32`-char secrets: `JWT_SECRET` (API) and `AI_SERVICE_SHARED_SECRET` (**identical** on API and AI services).
3. Configure `streetlight-care-api` env vars:
   - `DATABASE_URL` (Supabase Session Pooler), `DB_SSL=true`
   - `STORAGE_PROVIDER=supabase`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET=private-evidence`
   - `AI_PROVIDER_MODE=REAL_LOCAL`, `AI_SERVICE_URL=https://<your-render-ai>.onrender.com`, `AI_SERVICE_SHARED_SECRET`
   - `CORS_ORIGIN=https://<your-vercel-app>.vercel.app`, `COOKIE_SAME_SITE=lax`, `COOKIE_SECURE=true`

### Step D — Vercel Frontend (`vercel.json`)
1. Replace `https://REPLACE_WITH_RENDER_API_HOST.onrender.com/api/$1` in [vercel.json](file:///C:/streetlight-fault-system/vercel.json) with your live Render API URL.
2. Set `VITE_API_BASE_URL=/api/v1` in Vercel project settings.
3. Deploy and verify live cloud smoke checks (`GET /api/v1/health`, Supabase private storage upload/auth download verification, Linux Docker AI inference, `HttpOnly; Secure; SameSite=Lax` cookie round-trip, and AI-offline fallback).
