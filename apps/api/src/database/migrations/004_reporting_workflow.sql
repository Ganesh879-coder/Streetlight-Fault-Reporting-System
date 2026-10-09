-- Migration 004: Streetlight Reporting Workflow & Atomic Sequences
-- Location: Macche, Belagavi
-- VTU Community Project for CSE

-- 1. Sequential report code generator (thread-safe, collision-free under concurrent load)
CREATE SEQUENCE IF NOT EXISTS report_code_seq START WITH 1 INCREMENT BY 1;

-- 2. Link evidence_uploads with reports
ALTER TABLE reports ADD COLUMN IF NOT EXISTS evidence_id UUID REFERENCES evidence_uploads(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_evidence_id_unique ON reports(evidence_id) WHERE evidence_id IS NOT NULL;

-- 3. Reverse reference on evidence_uploads for quick bidirectional lookups
ALTER TABLE evidence_uploads ADD COLUMN IF NOT EXISTS report_id UUID REFERENCES reports(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_evidence_report_id ON evidence_uploads(report_id);
