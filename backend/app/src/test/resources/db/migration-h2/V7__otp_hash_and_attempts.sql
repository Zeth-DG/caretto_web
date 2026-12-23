-- Copia H2 de V7 (solo tests).
ALTER TABLE auth_otp_codes ALTER COLUMN code SET DATA TYPE VARCHAR(255);
ALTER TABLE auth_otp_codes ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE auth_otp_codes ADD COLUMN created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW();

CREATE INDEX idx_auth_otp_user ON auth_otp_codes(user_id);
