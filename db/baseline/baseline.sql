-- PostgreSQL 17 / Neon Baseline Schema for RadiBoilerplate

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.schema_migrations (
    name        text PRIMARY KEY,
    checksum    text NOT NULL,
    applied_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.operation_locks (
    operation_key   varchar(256) PRIMARY KEY,
    owner_instance  varchar(256) NOT NULL,
    expires_at      timestamptz NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    created_by      uuid NULL,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    updated_by      uuid NULL,
    is_deleted      boolean NOT NULL DEFAULT false,
    deleted_at      timestamptz NULL,
    deleted_by      uuid NULL
);

CREATE TABLE IF NOT EXISTS public.operation_lock_history (
    id                uuid PRIMARY KEY,
    operation_key     varchar(256) NOT NULL,
    owner_instance    varchar(256) NOT NULL,
    lock_created_at   timestamptz NOT NULL,
    released_at       timestamptz NOT NULL,
    duration_seconds  numeric(18, 4) NOT NULL,
    has_expired       boolean NOT NULL DEFAULT false,
    created_at        timestamptz NOT NULL DEFAULT now(),
    created_by        uuid NULL,
    updated_at        timestamptz NOT NULL DEFAULT now(),
    updated_by        uuid NULL,
    is_deleted        boolean NOT NULL DEFAULT false,
    deleted_at        timestamptz NULL,
    deleted_by        uuid NULL
);

CREATE TABLE IF NOT EXISTS public.idempotency_records (
    id               uuid PRIMARY KEY,
    idempotency_key  varchar(128) NOT NULL,
    request_name     varchar(256) NOT NULL,
    request_hash     varchar(128) NOT NULL,
    user_id          uuid NULL,
    status           varchar(32) NOT NULL DEFAULT 'completed'
                     CONSTRAINT idempotency_records_status_check CHECK (status IN ('pending', 'completed')),
    status_code      integer NOT NULL DEFAULT 0,
    response_json    jsonb NOT NULL DEFAULT '{}'::jsonb,
    expires_at       timestamptz NOT NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    created_by       uuid NULL,
    updated_at       timestamptz NOT NULL DEFAULT now(),
    updated_by       uuid NULL,
    is_deleted       boolean NOT NULL DEFAULT false,
    deleted_at       timestamptz NULL,
    deleted_by       uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_idempotency_records_key
    ON public.idempotency_records (idempotency_key)
    WHERE is_deleted = false;

CREATE TABLE IF NOT EXISTS public.audit_log (
    id          uuid PRIMARY KEY,
    actor_id    uuid NOT NULL,
    action      varchar(120) NOT NULL,
    target      varchar(200) NULL,
    details     text NULL,
    old_value   text NULL,
    new_value   text NULL,
    reason      text NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    created_by  uuid NULL,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    updated_by  uuid NULL,
    is_deleted  boolean NOT NULL DEFAULT false,
    deleted_at  timestamptz NULL,
    deleted_by  uuid NULL
);

CREATE OR REPLACE FUNCTION public.prevent_append_only_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Append-only table % cannot be updated or deleted.', TG_TABLE_NAME
        USING ERRCODE = 'P0001';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_log_immutable ON public.audit_log;
CREATE TRIGGER trg_audit_log_immutable
    BEFORE UPDATE OR DELETE ON public.audit_log
    FOR EACH ROW EXECUTE FUNCTION public.prevent_append_only_mutation();

CREATE TABLE IF NOT EXISTS public.error_logs (
    id              uuid PRIMARY KEY,
    message         text NOT NULL,
    stack_trace     text NULL,
    exception_type  varchar(256) NULL,
    source          varchar(256) NULL,
    path            varchar(512) NULL,
    method          varchar(16) NULL,
    query_string    text NULL,
    status_code     integer NULL,
    user_id         uuid NULL,
    trace_id        varchar(128) NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    created_by      uuid NULL,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    updated_by      uuid NULL,
    is_deleted      boolean NOT NULL DEFAULT false,
    deleted_at      timestamptz NULL,
    deleted_by      uuid NULL
);

CREATE TABLE IF NOT EXISTS public.workflow_resources (
    id              uuid PRIMARY KEY,
    resource_table  varchar(120) NOT NULL,
    owner_id        uuid NOT NULL,
    scope_id        uuid NULL,
    payload_json    jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at      timestamptz NOT NULL DEFAULT now(),
    created_by      uuid NULL,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    updated_by      uuid NULL,
    is_deleted      boolean NOT NULL DEFAULT false,
    deleted_at      timestamptz NULL,
    deleted_by      uuid NULL
);

CREATE TABLE IF NOT EXISTS public.app_settings (
    key         varchar(120) PRIMARY KEY,
    value_json  jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.users (
    id             uuid PRIMARY KEY,
    full_name      varchar(120) NOT NULL,
    email          varchar(256) NOT NULL,
    password_hash  varchar(512) NOT NULL,
    role           varchar(32) NOT NULL DEFAULT 'User'
                   CONSTRAINT users_role_check CHECK (role IN ('Admin', 'User')),
    is_active      boolean NOT NULL DEFAULT true,
    created_at     timestamptz NOT NULL DEFAULT now(),
    created_by     uuid NULL,
    updated_at     timestamptz NOT NULL DEFAULT now(),
    updated_by     uuid NULL,
    is_deleted     boolean NOT NULL DEFAULT false,
    deleted_at     timestamptz NULL,
    deleted_by     uuid NULL
);

CREATE TABLE IF NOT EXISTS public.job_health_logs (
    id           uuid PRIMARY KEY,
    source       varchar(120) NOT NULL,
    is_healthy   boolean NOT NULL,
    detail       varchar(512) NULL,
    recorded_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_job_health_logs_recorded_at
    ON public.job_health_logs (recorded_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS ux_users_email_active
    ON public.users (lower(email))
    WHERE is_deleted = false;

CREATE TABLE IF NOT EXISTS public.refresh_tokens (
    id                       uuid PRIMARY KEY,
    user_id                  uuid NOT NULL REFERENCES public.users(id),
    token_hash               varchar(128) NOT NULL,
    expires_at               timestamptz NOT NULL,
    revoked_at               timestamptz NULL,
    replaced_by_token_hash   varchar(128) NULL,
    created_at               timestamptz NOT NULL DEFAULT now(),
    created_by               uuid NULL,
    updated_at               timestamptz NOT NULL DEFAULT now(),
    updated_by               uuid NULL,
    is_deleted               boolean NOT NULL DEFAULT false,
    deleted_at               timestamptz NULL,
    deleted_by               uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_refresh_tokens_hash_active
    ON public.refresh_tokens (token_hash)
    WHERE is_deleted = false;

CREATE TABLE IF NOT EXISTS public.items (
    id           uuid PRIMARY KEY,
    code         varchar(64) NOT NULL,
    name         varchar(160) NOT NULL,
    description  varchar(1000) NULL,
    status       varchar(32) NOT NULL DEFAULT 'active'
                 CONSTRAINT items_status_check CHECK (status IN ('active', 'archived')),
    owner_id     uuid NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    created_by   uuid NULL,
    updated_at   timestamptz NOT NULL DEFAULT now(),
    updated_by   uuid NULL,
    is_deleted   boolean NOT NULL DEFAULT false,
    deleted_at   timestamptz NULL,
    deleted_by   uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_items_code_active
    ON public.items (code)
    WHERE is_deleted = false;

CREATE TABLE IF NOT EXISTS public.products (
    id            uuid PRIMARY KEY,
    sku           varchar(64) NOT NULL,
    name          varchar(160) NOT NULL,
    description   varchar(1000) NOT NULL DEFAULT '',
    category      varchar(64) NOT NULL
                  CONSTRAINT products_category_check CHECK (category IN ('Electronics', 'Workspace', 'Audio', 'Accessories')),
    price         numeric(12, 2) NOT NULL
                  CONSTRAINT products_price_check CHECK (price >= 0),
    currency      varchar(8) NOT NULL DEFAULT 'USD',
    rating        numeric(3, 2) NOT NULL DEFAULT 0
                  CONSTRAINT products_rating_check CHECK (rating >= 0 AND rating <= 5),
    review_count  integer NOT NULL DEFAULT 0
                  CONSTRAINT products_review_count_check CHECK (review_count >= 0),
    in_stock      boolean NOT NULL DEFAULT true,
    badge         varchar(64) NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    created_by    uuid NULL,
    updated_at    timestamptz NOT NULL DEFAULT now(),
    updated_by    uuid NULL,
    is_deleted    boolean NOT NULL DEFAULT false,
    deleted_at    timestamptz NULL,
    deleted_by    uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_products_sku_active
    ON public.products (lower(sku))
    WHERE is_deleted = false;
