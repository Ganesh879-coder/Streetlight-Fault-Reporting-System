-- Migration 009: Phase 4 Admin Management, Maintenance Work Orders & Priority
-- Scope: Belagavi City Pilot Demonstration Data & Maintenance Extensions
-- Belagavi City & Macche

-- 1. Extend reports with priority, assigned technician, and target resolution
ALTER TABLE reports ADD COLUMN IF NOT EXISTS priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM'
    CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW'));

ALTER TABLE reports ADD COLUMN IF NOT EXISTS target_resolution_at TIMESTAMPTZ;

-- 2. Technicians table for maintenance crew management
CREATE TABLE IF NOT EXISTS technicians (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(150) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    email VARCHAR(255) UNIQUE,
    specialization VARCHAR(100) NOT NULL DEFAULT 'ELECTRICAL_LINE',
    assigned_zone VARCHAR(100) NOT NULL DEFAULT 'Belagavi City',
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Work orders and assignments table
CREATE TABLE IF NOT EXISTS work_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    work_order_code VARCHAR(50) UNIQUE NOT NULL,
    report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    technician_id UUID NOT NULL REFERENCES technicians(id) ON DELETE RESTRICT,
    assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
    priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
    status VARCHAR(50) NOT NULL DEFAULT 'ASSIGNED'
        CHECK (status IN ('ASSIGNED', 'IN_PROGRESS', 'AWAITING_VERIFICATION', 'COMPLETED', 'CANCELLED')),
    instructions TEXT,
    target_date TIMESTAMPTZ,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    completion_notes TEXT,
    repair_evidence_id UUID REFERENCES evidence_uploads(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Audit logs table for administrative action tracking
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    target_type VARCHAR(50) NOT NULL,
    target_id VARCHAR(100),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Additional asset management fields on streetlights
ALTER TABLE streetlights ADD COLUMN IF NOT EXISTS landmark VARCHAR(255);
ALTER TABLE streetlights ADD COLUMN IF NOT EXISTS coordinate_source VARCHAR(100) NOT NULL DEFAULT 'SYNTHETIC_PILOT_SURVEY';
ALTER TABLE streetlights ADD COLUMN IF NOT EXISTS is_verified_asset BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE streetlights ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE streetlights ADD COLUMN IF NOT EXISTS installation_date DATE;
ALTER TABLE streetlights ADD COLUMN IF NOT EXISTS last_inspected_at TIMESTAMPTZ;

-- 6. Indexes for high-performance admin querying
CREATE INDEX IF NOT EXISTS idx_reports_priority ON reports(priority);
CREATE INDEX IF NOT EXISTS idx_work_orders_report_id ON work_orders(report_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_technician_id ON work_orders(technician_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_status ON work_orders(status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_technicians_is_available ON technicians(is_available);

-- 7. Seed initial synthetic demonstration maintenance technicians for Belagavi City (Pilot Demonstration Data Only)
INSERT INTO technicians (full_name, phone, email, specialization, assigned_zone, is_available)
VALUES
    ('Ramesh Patil (Lineman Lead - Synthetic Demo)', '+91 94481 12345', 'ramesh.patil@demo.belagavi.local', 'HIGH_MAST_LED', 'Macche & Industrial Zone (Demo Pilot)', TRUE),
    ('Suresh Kulkarni (Senior Wireman - Synthetic Demo)', '+91 94481 23456', 'suresh.kulkarni@demo.belagavi.local', 'ELECTRICAL_LINE', 'Tilakwadi & Camp Zone (Demo Pilot)', TRUE),
    ('Vinod Naik (Electrical Specialist - Synthetic Demo)', '+91 94481 34567', 'vinod.naik@demo.belagavi.local', 'POLE_STRUCTURAL', 'Shahapur & City Center (Demo Pilot)', TRUE),
    ('Anand Deshpande (Maintenance Crew - Synthetic Demo)', '+91 94481 45678', 'anand.deshpande@demo.belagavi.local', 'BALLAST_DRIVER_REPLACEMENT', 'Macche West & NH4A (Demo Pilot)', TRUE)
ON CONFLICT (email) DO NOTHING;
