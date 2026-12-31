-- Migration 013: Supabase PostgREST Row-Level Security (RLS) Lockdown
-- Enables RLS on all public schema tables without FORCE ROW LEVEL SECURITY and
-- without permissive anon/authenticated policies.
--
-- Security effect:
--   * Direct Supabase PostgREST requests using anon/publishable keys are denied by default.
--   * Express API connections (table owner / BYPASSRLS postgres role) and local
--     PostgreSQL continue operating normally under application-layer RBAC.

ALTER TABLE IF EXISTS public._migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.images ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.evidence_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ai_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ai_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ai_feedback_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ai_model_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.streetlights ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.technicians ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.work_order_updates ENABLE ROW LEVEL SECURITY;
