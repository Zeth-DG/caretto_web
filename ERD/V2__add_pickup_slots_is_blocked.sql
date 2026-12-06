-- V2: bloqueo manual de franjas de recolección
-- Base: PostgreSQL (Neon)
--
-- Un slot con is_blocked = TRUE no se ofrece en GET /pickup-slots,
-- aunque todavía tenga cupo disponible.

ALTER TABLE pickup_slots
  ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN NOT NULL DEFAULT FALSE;

-- Acelera la consulta pública de slots disponibles por fecha.
CREATE INDEX IF NOT EXISTS idx_pickup_slots_date_blocked
  ON pickup_slots (slot_date, is_blocked);
