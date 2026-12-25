-- Incremental migration 0018: stored user language (STORY-049). Messages caused by someone else or by
-- the system use it. Idempotent.

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS preferred_language text NOT NULL DEFAULT 'ar';

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_preferred_language_check;
ALTER TABLE public.users ADD CONSTRAINT users_preferred_language_check
    CHECK (preferred_language IN ('ar','en'));
