-- Migration 007: Streetlight Physical Assets & Citywide Status Registry
-- Urban Local Body: City Corporation Belagavi (CCB) / Belagavi Mahanagara Palike
-- Covers Macche (Ward 52) and all municipal localities

-- 1. Streetlights inventory table
CREATE TABLE IF NOT EXISTS streetlights (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pole_number VARCHAR(50) UNIQUE NOT NULL,
    locality VARCHAR(100) NOT NULL,
    ward_number INT,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    pole_type VARCHAR(50) NOT NULL DEFAULT 'TUBULAR_STEEL',
    lamp_type VARCHAR(50) NOT NULL DEFAULT 'LED_70W',
    address_text TEXT,
    verified_operational_status VARCHAR(50) NOT NULL DEFAULT 'UNKNOWN'
        CHECK (verified_operational_status IN ('UNKNOWN', 'WORKING', 'DEFECTIVE')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Link reports to streetlights (foreign key with SET NULL on asset deletion)
ALTER TABLE reports ADD COLUMN IF NOT EXISTS streetlight_id UUID REFERENCES streetlights(id) ON DELETE SET NULL;

-- 3. Indexes for fast geospatial, locality and status lookups
CREATE INDEX IF NOT EXISTS idx_streetlights_locality ON streetlights(locality);
CREATE INDEX IF NOT EXISTS idx_streetlights_coords ON streetlights(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_reports_streetlight_id ON reports(streetlight_id);

-- 4. Seed registered streetlights with actual GPS coordinates in Belagavi city
INSERT INTO streetlights (pole_number, locality, ward_number, latitude, longitude, pole_type, lamp_type, address_text, verified_operational_status)
VALUES
    -- Macche (Ward 52 - Study Area)
    ('SL-BGV-MCH-001', 'Macche', 52, 15.8617000, 74.4578000, 'TUBULAR_STEEL', 'LED_70W', 'VTU Campus Main Gate Road, Macche', 'UNKNOWN'),
    ('SL-BGV-MCH-002', 'Macche', 52, 15.8652000, 74.4521000, 'OCTAGONAL_GI', 'LED_90W', 'Macche Industrial Estate Cross, Macche', 'UNKNOWN'),
    ('SL-BGV-MCH-003', 'Macche', 52, 15.8591000, 74.4612000, 'TUBULAR_STEEL', 'LED_70W', 'Old Village Road near Bus Shelter, Macche', 'UNKNOWN'),
    ('SL-BGV-MCH-004', 'Macche', 52, 15.8574000, 74.4543000, 'OCTAGONAL_GI', 'LED_90W', 'NH 4A Junction, Macche Outer', 'UNKNOWN'),

    -- Tilakwadi (Ward 38)
    ('SL-BGV-TLK-001', 'Tilakwadi', 38, 15.8425000, 74.5085000, 'TUBULAR_STEEL', 'LED_70W', 'Congress Road, 1st Railway Gate, Tilakwadi', 'UNKNOWN'),
    ('SL-BGV-TLK-002', 'Tilakwadi', 38, 15.8391000, 74.5042000, 'TUBULAR_STEEL', 'LED_70W', 'RPD College Corner, Tilakwadi', 'UNKNOWN'),
    ('SL-BGV-TLK-003', 'Tilakwadi', 38, 15.8462000, 74.5121000, 'OCTAGONAL_GI', 'LED_90W', 'Deshmukh Road, 2nd Gate, Tilakwadi', 'UNKNOWN'),

    -- Shahapur (Ward 44)
    ('SL-BGV-SHP-001', 'Shahapur', 44, 15.8360000, 74.5160000, 'TUBULAR_STEEL', 'LED_70W', 'Khade Bazar, Basaveshwar Circle, Shahapur', 'UNKNOWN'),
    ('SL-BGV-SHP-002', 'Shahapur', 44, 15.8325000, 74.5192000, 'TUBULAR_STEEL', 'LED_70W', 'Nath Pai Circle, Shahapur', 'UNKNOWN'),

    -- Belagavi Camp / Fort (Ward 15)
    ('SL-BGV-CMP-001', 'Belagavi Camp / Fort', 15, 15.8590000, 74.5200000, 'HERITAGE_CAST_IRON', 'LED_70W', 'Belagavi Fort Main Entrance Gate, Camp', 'UNKNOWN'),
    ('SL-BGV-CMP-002', 'Belagavi Camp / Fort', 15, 15.8621000, 74.5142000, 'TUBULAR_STEEL', 'LED_70W', 'Club Road, Cantonment Board, Camp', 'UNKNOWN'),
    ('SL-BGV-CMP-003', 'Belagavi Camp / Fort', 15, 15.8569000, 74.5114000, 'HIGH_MAST', 'LED_200W', 'Rani Chennamma Circle, City Corporation HQ', 'UNKNOWN'),

    -- Vadgaon (Ward 47)
    ('SL-BGV-VAD-001', 'Vadgaon', 47, 15.8310000, 74.5020000, 'TUBULAR_STEEL', 'LED_70W', 'Vadgaon Main Road Market, Vadgaon', 'UNKNOWN'),
    ('SL-BGV-VAD-002', 'Vadgaon', 47, 15.8281000, 74.4983000, 'TUBULAR_STEEL', 'LED_70W', 'Madhavpur Vadgaon Road, Vadgaon', 'UNKNOWN'),

    -- Nehru Nagar / KLE (Ward 8)
    ('SL-BGV-NHR-001', 'Nehru Nagar / KLE', 8, 15.8850000, 74.5150000, 'OCTAGONAL_GI', 'LED_90W', 'JNMC / KLE Hospital Main Entrance, Nehru Nagar', 'UNKNOWN'),
    ('SL-BGV-NHR-002', 'Nehru Nagar / KLE', 8, 15.8812000, 74.5181000, 'TUBULAR_STEEL', 'LED_70W', 'Nehru Nagar Circle, Double Road, Nehru Nagar', 'UNKNOWN'),

    -- Udyambag (Ward 50)
    ('SL-BGV-UDY-001', 'Udyambag / Angol', 50, 15.8250000, 74.4850000, 'OCTAGONAL_GI', 'LED_90W', 'Udyambag Industrial Estate 1st Cross', 'UNKNOWN'),

    -- Peeranwadi (Ward 51)
    ('SL-BGV-PRN-001', 'Peeranwadi', 51, 15.8450000, 74.4650000, 'TUBULAR_STEEL', 'LED_70W', 'Peeranwadi Cross, Belagavi-Goa Highway', 'UNKNOWN'),

    -- Hindwadi (Ward 36)
    ('SL-BGV-HND-001', 'Hindwadi', 36, 15.8490000, 74.4980000, 'TUBULAR_STEEL', 'LED_70W', 'Mahadwar Road, Hindwadi 3rd Cross', 'UNKNOWN')
ON CONFLICT (pole_number) DO NOTHING;
