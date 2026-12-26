-- Copia H2 de V2 (solo tests).
ALTER TABLE pickup_slots
  ADD COLUMN is_blocked BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX idx_pickup_slots_date_blocked
  ON pickup_slots (slot_date, is_blocked);
