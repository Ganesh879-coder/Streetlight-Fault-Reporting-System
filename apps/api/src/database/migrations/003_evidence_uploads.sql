-- Migration 003: Staged Evidence Uploads & Geospatial Metadata
-- Location: Macche, Belagavi
-- VTU Community Project for CSE

CREATE TABLE IF NOT EXISTS evidence_uploads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    storage_path TEXT NOT NULL,
    mime_type VARCHAR(50) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    sha256_hash CHAR(64) NOT NULL,
    width_px INTEGER,
    height_px INTEGER,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    gps_accuracy_meters NUMERIC(8, 2),
    client_captured_at TIMESTAMPTZ,
    server_received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_outside_study_area BOOLEAN NOT NULL DEFAULT FALSE,
    distance_from_center_km NUMERIC(8, 2),
    status VARCHAR(50) NOT NULL DEFAULT 'STAGED' CHECK (status IN ('STAGED', 'ATTACHED', 'EXPIRED', 'DISCARDED')),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '48 hours'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evidence_user_id ON evidence_uploads(user_id);
CREATE INDEX IF NOT EXISTS idx_evidence_sha256_hash ON evidence_uploads(sha256_hash);
CREATE INDEX IF NOT EXISTS idx_evidence_status ON evidence_uploads(status);
CREATE INDEX IF NOT EXISTS idx_evidence_created_at ON evidence_uploads(created_at DESC);
