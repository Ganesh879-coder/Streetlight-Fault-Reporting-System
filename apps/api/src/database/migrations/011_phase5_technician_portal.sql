-- Migration 011: Phase 5 Maintenance Technician Portal, Field Workflow & Inventory Management

-- 1. Extend users role constraint to include TECHNICIAN (admin-provisioned only)
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('RESIDENT', 'ADMIN', 'TECHNICIAN'));

-- 2. Link technicians to user authentication accounts and qualification metadata
ALTER TABLE technicians ADD COLUMN IF NOT EXISTS user_id UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE technicians ADD COLUMN IF NOT EXISTS qualification VARCHAR(100) NOT NULL DEFAULT 'CERTIFIED_ELECTRICIAN';
ALTER TABLE technicians ADD COLUMN IF NOT EXISTS safety_certified BOOLEAN NOT NULL DEFAULT TRUE;
CREATE INDEX IF NOT EXISTS idx_technicians_user_id ON technicians(user_id);

-- 3. Extend work_orders status constraint and workflow telemetry fields
ALTER TABLE work_orders DROP CONSTRAINT IF EXISTS work_orders_status_check;
ALTER TABLE work_orders ADD CONSTRAINT work_orders_status_check CHECK (
    status IN (
        'ASSIGNED',
        'ACCEPTED',
        'IN_PROGRESS',
        'DELAYED',
        'AWAITING_VERIFICATION',
        'COMPLETED',
        'RETURNED',
        'CANCELLED'
    )
);

ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS before_evidence_id UUID REFERENCES evidence_uploads(id) ON DELETE SET NULL;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS delay_reason TEXT;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS estimated_completion_at TIMESTAMPTZ;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS checklist JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS admin_review_notes TEXT;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_work_orders_tech_status ON work_orders(technician_id, status);

-- 4. Immutable field maintenance update & review log
CREATE TABLE IF NOT EXISTS work_order_updates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    work_order_id UUID NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action_type VARCHAR(50) NOT NULL,
    previous_status VARCHAR(50),
    new_status VARCHAR(50),
    notes TEXT,
    delay_reason TEXT,
    checklist JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_work_order_updates_wo_id ON work_order_updates(work_order_id);
CREATE INDEX IF NOT EXISTS idx_work_order_updates_created_at ON work_order_updates(created_at DESC);
