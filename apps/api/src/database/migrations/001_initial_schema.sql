-- Streetlight Care: Initial PostgreSQL Schema Migration
-- Location: Macche, Belagavi
-- VTU Community Project for CSE

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users table (Residents and Administrators)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(30),
    role VARCHAR(30) NOT NULL DEFAULT 'RESIDENT' CHECK (role IN ('RESIDENT', 'ADMIN')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Fault reports
CREATE TABLE IF NOT EXISTS reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_code VARCHAR(50) UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category VARCHAR(50) NOT NULL CHECK (category IN (
        'OUTAGE', 'FLICKERING', 'BROKEN_FIXTURE', 'DAY_BURNING', 
        'EXPOSED_WIRING', 'POLE_DAMAGE', 'OTHER'
    )),
    description TEXT NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN (
        'SUBMITTED', 'AI_REVIEW', 'PENDING_VERIFICATION', 'VERIFIED',
        'IN_PROGRESS', 'RESOLVED', 'DUPLICATE', 'REJECTED', 'NEEDS_MORE_INFORMATION'
    )),
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    gps_accuracy_meters NUMERIC(8, 2),
    address_text TEXT,
    ward_village VARCHAR(100) NOT NULL DEFAULT 'Macche, Belagavi',
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Stored image assets (stored securely on private filesystem)
CREATE TABLE IF NOT EXISTS images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    image_type VARCHAR(50) NOT NULL DEFAULT 'INITIAL_REPORT' CHECK (image_type IN ('INITIAL_REPORT', 'REPAIR_EVIDENCE')),
    storage_path TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    sha256_hash CHAR(64) NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Hybrid AI analysis telemetry and authenticity risk
CREATE TABLE IF NOT EXISTS ai_analysis (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    image_id UUID REFERENCES images(id) ON DELETE SET NULL,
    streetlight_detected BOOLEAN NOT NULL DEFAULT FALSE,
    fault_category VARCHAR(50),
    fault_confidence NUMERIC(4, 3) NOT NULL DEFAULT 0.000,
    severity_score NUMERIC(4, 3) NOT NULL DEFAULT 0.000,
    duplicate_risk VARCHAR(20) NOT NULL DEFAULT 'LOW' CHECK (duplicate_risk IN ('LOW', 'MEDIUM', 'HIGH')),
    duplicate_of_report_id UUID REFERENCES reports(id) ON DELETE SET NULL,
    authenticity_risk VARCHAR(20) NOT NULL DEFAULT 'LOW' CHECK (authenticity_risk IN ('LOW', 'MEDIUM', 'HIGH')),
    authenticity_score NUMERIC(4, 3) NOT NULL DEFAULT 0.000,
    authenticity_signals JSONB NOT NULL DEFAULT '[]'::jsonb,
    summary_resident TEXT NOT NULL,
    technical_notes_admin TEXT NOT NULL,
    raw_provider_response JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Immutable status history audit trail
CREATE TABLE IF NOT EXISTS status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    old_status VARCHAR(50),
    new_status VARCHAR(50) NOT NULL,
    changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    remarks TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. General system audit logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id VARCHAR(100),
    details JSONB DEFAULT '{}'::jsonb,
    ip_address VARCHAR(45),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance & query optimization
CREATE INDEX IF NOT EXISTS idx_reports_user_id ON reports(user_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_category ON reports(category);
CREATE INDEX IF NOT EXISTS idx_reports_created_at ON reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_coordinates ON reports(latitude, longitude);

CREATE INDEX IF NOT EXISTS idx_images_report_id ON images(report_id);
CREATE INDEX IF NOT EXISTS idx_images_sha256_hash ON images(sha256_hash);

CREATE INDEX IF NOT EXISTS idx_ai_analysis_report_id ON ai_analysis(report_id);
CREATE INDEX IF NOT EXISTS idx_status_history_report_id ON status_history(report_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
