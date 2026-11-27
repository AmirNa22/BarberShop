ALTER TABLE appointments ADD COLUMN tracking_code TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_tracking_code
    ON appointments(tracking_code)
    WHERE tracking_code IS NOT NULL;
