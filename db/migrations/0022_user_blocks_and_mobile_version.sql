-- Incremental migration 0022: user blocks and mobile version settings (STORY-060). Idempotent.

-- 1. Who blocked whom. Unblocking removes the row.
CREATE TABLE IF NOT EXISTS public.user_blocks (
    blocker_id  uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    blocked_id  uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    created_by  uuid NULL,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    updated_by  uuid NULL,
    is_deleted  boolean NOT NULL DEFAULT false,
    deleted_at  timestamptz NULL,
    deleted_by  uuid NULL,
    CONSTRAINT user_blocks_pkey PRIMARY KEY (blocker_id, blocked_id),
    CONSTRAINT user_blocks_not_self_check CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS ix_user_blocks_blocked
    ON public.user_blocks (blocked_id);

-- 2. Minimum app version and store links. Empty means "not set".
INSERT INTO public.app_settings (key, value_json, updated_at)
VALUES
    ('Mobile.MinVersionIos',     '{"value":""}'::jsonb, now()),
    ('Mobile.MinVersionAndroid', '{"value":""}'::jsonb, now()),
    ('Mobile.StoreUrlIos',       '{"value":""}'::jsonb, now()),
    ('Mobile.StoreUrlAndroid',   '{"value":""}'::jsonb, now())
ON CONFLICT (key) DO NOTHING;

-- 3. Accounts deleted before STORY-056 still hold the email address in these two places.
UPDATE public.otp_codes AS o
SET destination = ''
FROM public.users AS u
WHERE u.id = o.user_id AND u.is_deleted = true AND o.destination <> '';

UPDATE public.user_external_logins AS e
SET provider_email = NULL
FROM public.users AS u
WHERE u.id = e.user_id AND u.is_deleted = true AND e.provider_email IS NOT NULL;
