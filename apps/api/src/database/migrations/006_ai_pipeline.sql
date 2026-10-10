-- Migration 006: Hybrid AI Fault Detection, Authenticity Risk & Durable Jobs
-- Location: Macche, Belagavi
-- VTU Community Project for CSE

-- 1. Durable background AI job tracking table
CREATE TABLE IF NOT EXISTS ai_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'PARTIAL', 'FAILED')),
    attempt_count INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 3,
    next_retry_at TIMESTAMPTZ,
    locked_at TIMESTAMPTZ,
    locked_by VARCHAR(100),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    error_category VARCHAR(100),
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ai_jobs_report_id UNIQUE (report_id)
);

CREATE INDEX IF NOT EXISTS idx_ai_jobs_status ON ai_jobs(status);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_queue ON ai_jobs(status, next_retry_at, locked_at);

-- 2. Perceptual hash storage on evidence uploads and images ledger
ALTER TABLE evidence_uploads ADD COLUMN IF NOT EXISTS phash VARCHAR(64);
ALTER TABLE images ADD COLUMN IF NOT EXISTS phash VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_evidence_uploads_phash ON evidence_uploads(phash);
CREATE INDEX IF NOT EXISTS idx_images_phash ON images(phash);

-- 3. Enhance ai_analysis with structured findings, composite scoring, and human review
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS job_id UUID REFERENCES ai_jobs(id) ON DELETE SET NULL;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS visual_findings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS authenticity_findings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS duplicate_findings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS composite_risk_score NUMERIC(4, 3) NOT NULL DEFAULT 0.000;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS composite_risk_level VARCHAR(20) NOT NULL DEFAULT 'LOW' CHECK (composite_risk_level IN ('LOW', 'MEDIUM', 'HIGH', 'INCONCLUSIVE'));
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS review_state VARCHAR(50) NOT NULL DEFAULT 'PENDING' CHECK (review_state IN ('PENDING', 'CONFIRMED', 'INCONCLUSIVE', 'FURTHER_INSPECTION_REQUIRED', 'REJECTED'));
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS review_remarks TEXT;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_ai_analysis_job_id ON ai_analysis(job_id);
CREATE INDEX IF NOT EXISTS idx_ai_analysis_review_state ON ai_analysis(review_state);
