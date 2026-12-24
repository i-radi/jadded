-- Incremental migration 0020: first-touch campaign attribution stored when an account is created (STORY-053).
-- Idempotent.

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS signup_utm_source text NULL,
    ADD COLUMN IF NOT EXISTS signup_utm_medium text NULL,
    ADD COLUMN IF NOT EXISTS signup_utm_campaign text NULL,
    ADD COLUMN IF NOT EXISTS signup_utm_content text NULL,
    ADD COLUMN IF NOT EXISTS signup_referrer_host text NULL,
    ADD COLUMN IF NOT EXISTS signup_landing_path text NULL;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_signup_attribution_length_check;
ALTER TABLE public.users ADD CONSTRAINT users_signup_attribution_length_check CHECK (
    char_length(signup_utm_source) <= 200
    AND char_length(signup_utm_medium) <= 200
    AND char_length(signup_utm_campaign) <= 200
    AND char_length(signup_utm_content) <= 200
    AND char_length(signup_referrer_host) <= 200
    AND char_length(signup_landing_path) <= 300);
