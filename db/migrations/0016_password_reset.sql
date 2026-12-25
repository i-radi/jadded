-- Incremental migration 0016: password reset (STORY-047). Lets otp_codes hold reset_password codes.
-- Idempotent.

ALTER TABLE public.otp_codes DROP CONSTRAINT IF EXISTS otp_codes_purpose_check;
ALTER TABLE public.otp_codes ADD CONSTRAINT otp_codes_purpose_check
    CHECK (purpose IN ('register_email','verify_whatsapp_phone','reset_password'));
