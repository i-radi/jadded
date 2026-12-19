-- Incremental migration 0008: Buyer abuse reporting and configurable auto-hide threshold (STORY-019).

CREATE TABLE IF NOT EXISTS public.listing_reports (
    id               uuid PRIMARY KEY,
    listing_id       uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
    reporter_id      uuid NOT NULL REFERENCES public.users(id),
    reason           varchar(32) NOT NULL
                     CONSTRAINT listing_reports_reason_check CHECK (reason IN ('FakePrice','MisleadingCondition','DisguisedMerchant','AlreadySold','Scam','Inappropriate')),
    details          varchar(500) NULL,
    status           varchar(32) NOT NULL DEFAULT 'Open'
                     CONSTRAINT listing_reports_status_check CHECK (status IN ('Open','Upheld','Dismissed')),
    resolved_by      uuid NULL REFERENCES public.users(id),
    resolved_at      timestamptz NULL,
    resolution_note  varchar(1000) NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    created_by       uuid NULL,
    updated_at       timestamptz NOT NULL DEFAULT now(),
    updated_by       uuid NULL,
    is_deleted       boolean NOT NULL DEFAULT false,
    deleted_at       timestamptz NULL,
    deleted_by       uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_listing_reports_listing_reporter
    ON public.listing_reports (listing_id, reporter_id)
    WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_listing_reports_status_created
    ON public.listing_reports (status, created_at ASC)
    WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_listing_reports_listing_status
    ON public.listing_reports (listing_id, status)
    WHERE is_deleted = false;

INSERT INTO public.app_settings (key, value_json, updated_at)
VALUES ('Moderation.AutoHideReportThreshold', '{"value":3}'::jsonb, now())
ON CONFLICT (key) DO NOTHING;
