-- Migration 012: Phase 6 Real Local AI Integration, Assessment Tracking, Model Registry & Feedback Ledger
-- Location: Belagavi City (Study Area: Macche)

-- 1. Extend ai_analysis table with structured Phase 6 real-inference metadata and provenance
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS provider_name VARCHAR(100) NOT NULL DEFAULT 'mock-vision-v1';
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS model_name VARCHAR(120) DEFAULT 'heuristic-mock-baseline-2026';
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS model_version VARCHAR(100) DEFAULT 'mock-v1';
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS analysis_status VARCHAR(40) NOT NULL DEFAULT 'COMPLETED';
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS assessment_outcome VARCHAR(50);
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS quality_metrics JSONB DEFAULT '{}'::jsonb;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS detected_objects JSONB DEFAULT '[]'::jsonb;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS predicted_class VARCHAR(60);
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS uncertainty_reasons JSONB DEFAULT '[]'::jsonb;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS recommended_action TEXT;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS processing_duration_ms INT;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS error_info TEXT;
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS feedback_category VARCHAR(60);
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS corrected_fault_category VARCHAR(50);
ALTER TABLE ai_analysis ADD COLUMN IF NOT EXISTS is_mock_baseline BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_ai_analysis_provider ON ai_analysis(provider_name);
CREATE INDEX IF NOT EXISTS idx_ai_analysis_status ON ai_analysis(analysis_status);
CREATE INDEX IF NOT EXISTS idx_ai_analysis_outcome ON ai_analysis(assessment_outcome);
CREATE INDEX IF NOT EXISTS idx_ai_analysis_model_ver ON ai_analysis(model_name, model_version);

-- Label any historical pre-Phase 6 mock rows accurately without removing or overwriting records
UPDATE ai_analysis
SET is_mock_baseline = TRUE,
    analysis_status = CASE WHEN analysis_status = 'COMPLETED' THEN 'MOCK_BASELINE' ELSE analysis_status END
WHERE provider_name = 'mock-vision-v1'
  AND (visual_findings->>'provider' = 'mock-vision-v1' OR visual_findings->>'provider' IS NULL);

-- 2. Immutable administrator feedback & override ledger for offline evaluation export
CREATE TABLE IF NOT EXISTS ai_feedback_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ai_analysis_id UUID NOT NULL REFERENCES ai_analysis(id) ON DELETE CASCADE,
    report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    admin_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    feedback_category VARCHAR(60) NOT NULL,
    previous_predicted_class VARCHAR(60),
    corrected_category VARCHAR(50),
    review_state VARCHAR(50) NOT NULL,
    remarks TEXT NOT NULL,
    model_name VARCHAR(120),
    model_version VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_feedback_report ON ai_feedback_history(report_id);
CREATE INDEX IF NOT EXISTS idx_ai_feedback_cat ON ai_feedback_history(feedback_category);

-- 3. Local AI Model Registry tracking sources, licenses, checksums, and independent evaluation status
CREATE TABLE IF NOT EXISTS ai_model_registry (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_key VARCHAR(100) UNIQUE NOT NULL,
    model_name VARCHAR(120) NOT NULL,
    model_version VARCHAR(60) NOT NULL,
    architecture VARCHAR(100) NOT NULL,
    license_name VARCHAR(100) NOT NULL,
    source_reference TEXT NOT NULL,
    sha256_checksum VARCHAR(64),
    file_size_bytes BIGINT,
    supported_classes JSONB NOT NULL DEFAULT '[]'::jsonb,
    unsupported_classes JSONB NOT NULL DEFAULT '[]'::jsonb,
    evaluation_status VARCHAR(40) NOT NULL DEFAULT 'NOT_EVALUATED',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
