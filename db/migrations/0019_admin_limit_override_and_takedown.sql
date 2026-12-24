-- Incremental migration 0019: admin listing-limit override, takedown, unban restore and moderation queue
-- waiting time (STORY-052). rejection_source already allows 'takedown' (0015). Idempotent.

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS listing_limit_override int NULL,
    ADD COLUMN IF NOT EXISTS listing_limit_override_until timestamptz NULL;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_listing_limit_override_check;
ALTER TABLE public.users ADD CONSTRAINT users_listing_limit_override_check
    CHECK (listing_limit_override BETWEEN 1 AND 50);

ALTER TABLE public.listings
    ADD COLUMN IF NOT EXISTS status_before_ban text NULL,
    ADD COLUMN IF NOT EXISTS note_before_ban text NULL,
    ADD COLUMN IF NOT EXISTS review_entered_at timestamptz NULL;

UPDATE public.listings
SET review_entered_at = updated_at
WHERE status = 'PendingReview' AND review_entered_at IS NULL;
