-- Incremental migration 0004: Social sign-in external logins for Google & Apple OAuth (STORY-031).

ALTER TABLE public.users
    ALTER COLUMN password_hash SET DEFAULT '';

CREATE TABLE IF NOT EXISTS public.user_external_logins (
    id                uuid PRIMARY KEY,
    user_id           uuid NOT NULL REFERENCES public.users(id),
    provider          varchar(32) NOT NULL
                      CONSTRAINT user_external_logins_provider_check CHECK (provider IN ('google', 'apple')),
    provider_subject  varchar(256) NOT NULL,
    provider_email    varchar(256) NULL,
    created_at        timestamptz NOT NULL DEFAULT now(),
    created_by        uuid NULL,
    updated_at        timestamptz NOT NULL DEFAULT now(),
    updated_by        uuid NULL,
    is_deleted        boolean NOT NULL DEFAULT false,
    deleted_at        timestamptz NULL,
    deleted_by        uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_user_external_logins_provider_subject_active
    ON public.user_external_logins (provider, provider_subject)
    WHERE is_deleted = false;

CREATE UNIQUE INDEX IF NOT EXISTS ux_user_external_logins_user_provider_active
    ON public.user_external_logins (user_id, provider)
    WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_user_external_logins_user_id
    ON public.user_external_logins (user_id)
    WHERE is_deleted = false;
