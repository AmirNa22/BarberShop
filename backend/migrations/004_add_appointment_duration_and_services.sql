ALTER TABLE appointments ADD COLUMN duration INTEGER NOT NULL DEFAULT 30;
ALTER TABLE appointments ADD COLUMN total_price INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS appointment_services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    service_id INTEGER NOT NULL REFERENCES services(id),
    service_name TEXT NOT NULL,
    price INTEGER NOT NULL,
    duration INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_appointment_services_apt_id ON appointment_services(appointment_id);
CREATE INDEX IF NOT EXISTS idx_appointment_services_svc_id ON appointment_services(service_id);

-- همگام‌سازی مدت و قیمت نوبت‌های قبلی با جدول خدمات در صورت وجود رکورد پیشین
UPDATE appointments
SET
    duration = COALESCE(
        (SELECT s.duration FROM services s WHERE s.name = appointments.service_name LIMIT 1),
        30
    ),
    total_price = COALESCE(
        (SELECT s.price FROM services s WHERE s.name = appointments.service_name LIMIT 1),
        0
    );

INSERT INTO appointment_services (appointment_id, service_id, service_name, price, duration)
SELECT a.id, s.id, s.name, s.price, s.duration
FROM appointments a
JOIN services s ON s.name = a.service_name
WHERE NOT EXISTS (
    SELECT 1 FROM appointment_services aps WHERE aps.appointment_id = a.id
);
