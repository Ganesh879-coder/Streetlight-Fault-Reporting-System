-- Migration 005: Admin Management & Resolution Enhancements
-- Location: Macche, Belagavi
-- VTU Community Project for CSE

-- 1. Support resolution metadata and before/after repair evidence attachment
ALTER TABLE reports ADD COLUMN IF NOT EXISTS resolved_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS resolution_notes TEXT;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS repair_evidence_id UUID REFERENCES evidence_uploads(id) ON DELETE SET NULL;

-- 2. Indexes for fast status analytics and repair evidence queries
CREATE INDEX IF NOT EXISTS idx_reports_resolved_at ON reports(resolved_at);
CREATE INDEX IF NOT EXISTS idx_reports_resolved_by ON reports(resolved_by);
CREATE INDEX IF NOT EXISTS idx_reports_repair_evidence ON reports(repair_evidence_id);
CREATE INDEX IF NOT EXISTS idx_images_image_type ON images(image_type);
