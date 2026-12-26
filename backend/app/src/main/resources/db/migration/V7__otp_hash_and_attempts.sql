-- V7: OTP hasheado (BCrypt), intentos y fecha de creacion
-- Base: PostgreSQL (Neon)
--
-- V1 guardaba el codigo en claro en VARCHAR(6). Ahora la columna `code`
-- almacena el hash BCrypt (60 chars, se amplia a 255 por holgura) y se
-- agregan `attempts` (max 5 intentos por codigo) y `created_at`.

ALTER TABLE auth_otp_codes ALTER COLUMN code TYPE VARCHAR(255);
ALTER TABLE auth_otp_codes ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE auth_otp_codes ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX idx_auth_otp_user ON auth_otp_codes(user_id);
