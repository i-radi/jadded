-- Incremental migration 0003: Mandatory email OTP verification for email/password registration (STORY-034).

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS is_email_verified boolean NOT NULL DEFAULT false;

-- One-time backfill for existing active/non-deleted Sprint 1 users so they are not locked out.
UPDATE public.users
SET is_email_verified = true
WHERE is_email_verified = false
  AND is_deleted = false;

CREATE TABLE IF NOT EXISTS public.otp_codes (
    id             uuid PRIMARY KEY,
    user_id        uuid NOT NULL REFERENCES public.users(id),
    channel        varchar(32) NOT NULL
                   CONSTRAINT otp_codes_channel_check CHECK (channel IN ('email', 'whatsapp')),
    purpose        varchar(64) NOT NULL
                   CONSTRAINT otp_codes_purpose_check CHECK (purpose IN ('register_email', 'verify_whatsapp_phone')),
    destination    varchar(256) NOT NULL,
    code_hash      varchar(128) NOT NULL,
    expires_at     timestamptz NOT NULL,
    attempt_count  integer NOT NULL DEFAULT 0
                   CONSTRAINT otp_codes_attempt_count_check CHECK (attempt_count >= 0),
    max_attempts   integer NOT NULL DEFAULT 5
                   CONSTRAINT otp_codes_max_attempts_check CHECK (max_attempts > 0),
    consumed_at    timestamptz NULL,
    created_at     timestamptz NOT NULL DEFAULT now(),
    created_by     uuid NULL,
    updated_at     timestamptz NOT NULL DEFAULT now(),
    updated_by     uuid NULL,
    is_deleted     boolean NOT NULL DEFAULT false,
    deleted_at     timestamptz NULL,
    deleted_by     uuid NULL
);

CREATE INDEX IF NOT EXISTS ix_otp_codes_user_channel_purpose_created
    ON public.otp_codes (user_id, channel, purpose, created_at DESC)
    WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_otp_codes_active_lookup
    ON public.otp_codes (user_id, channel, purpose)
    WHERE is_deleted = false AND consumed_at IS NULL;
