-- Incremental migration 0023: admin KPIs, audit search and pending-work digest (STORY-057). Idempotent.

-- 1. One row per successful contact reveal. Reveals made before this release are unknown and are never
--    back-filled from the listing counters.
CREATE TABLE IF NOT EXISTS public.listing_contact_reveals (
    id          uuid PRIMARY KEY,
    listing_id  uuid NOT NULL REFERENCES public.listings(id),
    user_id     uuid NULL REFERENCES public.users(id),
    channel     varchar(16) NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_listing_contact_reveals_created
    ON public.listing_contact_reveals (created_at);

CREATE INDEX IF NOT EXISTS ix_listing_contact_reveals_listing_created
    ON public.listing_contact_reveals (listing_id, created_at);

-- 2. When a listing first became public. approved_at is cleared by edit, resubmit and revision, so it
--    cannot be used for that.
ALTER TABLE public.listings
    ADD COLUMN IF NOT EXISTS first_published_at timestamptz NULL;

UPDATE public.listings
SET first_published_at = approved_at
WHERE first_published_at IS NULL AND approved_at IS NOT NULL;

-- 3. Audit log search. audit_log is append-only, so indexes only.
CREATE INDEX IF NOT EXISTS ix_audit_log_created_desc
    ON public.audit_log (created_at DESC);

CREATE INDEX IF NOT EXISTS ix_audit_log_actor_created
    ON public.audit_log (actor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_audit_log_action_created
    ON public.audit_log (action, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_audit_log_target_created
    ON public.audit_log (target, created_at DESC);

-- 4. Settings. ON CONFLICT keeps what an admin changed, and the first tracking start time.
INSERT INTO public.app_settings (key, value_json, updated_at)
VALUES
    ('Alerts.DigestEnabled',          '{"value":true}'::jsonb, now()),
    ('Alerts.PendingListingHours',    '{"value":12}'::jsonb,   now()),
    ('Alerts.PendingReportHours',     '{"value":12}'::jsonb,   now()),
    ('Alerts.PendingProofHours',      '{"value":6}'::jsonb,    now()),
    ('Alerts.DigestMinIntervalHours', '{"value":6}'::jsonb,    now()),
    ('Alerts.LastDigestSentAt',       '{"value":null}'::jsonb, now()),
    ('Kpis.RevealTrackingStartedAt',
        jsonb_build_object('value', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
        now())
ON CONFLICT (key) DO NOTHING;
