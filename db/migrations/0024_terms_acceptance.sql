-- Incremental migration 0024: terms and privacy acceptance (STORY-058). Idempotent.

-- 1. Which version of the terms the user accepted, and when. No back-fill: existing users are asked.
ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS terms_accepted_version varchar(20) NULL,
    ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz NULL;

-- 2. The API accepts names of up to 160 characters; the column held only 120. Widening only, so no
--    stored value changes.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'full_name'
          AND character_maximum_length < 160
    ) THEN
        ALTER TABLE public.users ALTER COLUMN full_name TYPE varchar(160);
    END IF;
END $$;
