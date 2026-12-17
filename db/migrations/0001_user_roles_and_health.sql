-- Incremental migration 0001: Align user roles to ('Admin', 'User') and add job_health_logs table.

ALTER TABLE public.users
    DROP CONSTRAINT IF EXISTS users_role_check;

UPDATE public.users
SET role = 'User'
WHERE role = 'Customer';

ALTER TABLE public.users
    ALTER COLUMN role SET DEFAULT 'User';

ALTER TABLE public.users
    ADD CONSTRAINT users_role_check CHECK (role IN ('Admin', 'User'));

CREATE TABLE IF NOT EXISTS public.job_health_logs (
    id           uuid PRIMARY KEY,
    source       varchar(120) NOT NULL,
    is_healthy   boolean NOT NULL,
    detail       varchar(512) NULL,
    recorded_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_job_health_logs_recorded_at
    ON public.job_health_logs (recorded_at DESC);
