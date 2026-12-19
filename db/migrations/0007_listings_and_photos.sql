-- Incremental migration 0007: Listings and listing photos with structured condition cards,
-- moderation lifecycle statuses, and idempotency support (STORY-014).

CREATE TABLE IF NOT EXISTS public.listings (
    id                  uuid PRIMARY KEY,
    seller_id           uuid NOT NULL REFERENCES public.users(id),
    category_id         uuid NOT NULL REFERENCES public.categories(id),
    governorate_id      uuid NOT NULL REFERENCES public.governorates(id),
    district_id         uuid NOT NULL REFERENCES public.districts(id),
    title               varchar(120) NOT NULL,
    description         varchar(3000) NOT NULL,
    price_egp           numeric(12,2) NOT NULL
                        CONSTRAINT listings_price_check CHECK (price_egp > 0),
    is_negotiable       boolean NOT NULL DEFAULT false,
    condition           varchar(32) NOT NULL
                        CONSTRAINT listings_condition_check CHECK (condition IN ('NewSealed','LikeNew','UsedGood','NeedsMaintenance')),
    defect_description  varchar(1000) NULL,
    has_delivery        boolean NOT NULL DEFAULT false,
    is_featured         boolean NOT NULL DEFAULT false,
    attributes_json     jsonb NOT NULL DEFAULT '{}'::jsonb,
    status              varchar(32) NOT NULL DEFAULT 'PendingReview'
                        CONSTRAINT listings_status_check CHECK (status IN ('Draft','PendingReview','Approved','NeedsRevision','Rejected','Sold','Expired','SuspendedByReports')),
    moderation_note     varchar(1000) NULL,
    approved_at         timestamptz NULL,
    expires_at          timestamptz NULL,
    sold_at             timestamptz NULL,
    idempotency_key     varchar(128) NULL,
    created_at          timestamptz NOT NULL DEFAULT now(),
    created_by          uuid NULL,
    updated_at          timestamptz NOT NULL DEFAULT now(),
    updated_by          uuid NULL,
    is_deleted          boolean NOT NULL DEFAULT false,
    deleted_at          timestamptz NULL,
    deleted_by          uuid NULL
);

CREATE TABLE IF NOT EXISTS public.listing_photos (
    id            uuid PRIMARY KEY,
    listing_id    uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
    storage_key   varchar(512) NOT NULL,
    url           varchar(1024) NOT NULL,
    sort_order    integer NOT NULL DEFAULT 0
                  CONSTRAINT listing_photos_sort_order_check CHECK (sort_order >= 0),
    is_cover      boolean NOT NULL DEFAULT false,
    content_type  varchar(64) NOT NULL DEFAULT 'image/jpeg',
    size_bytes    bigint NOT NULL DEFAULT 0
                  CONSTRAINT listing_photos_size_bytes_check CHECK (size_bytes >= 0),
    created_at    timestamptz NOT NULL DEFAULT now(),
    created_by    uuid NULL,
    updated_at    timestamptz NOT NULL DEFAULT now(),
    updated_by    uuid NULL,
    is_deleted    boolean NOT NULL DEFAULT false,
    deleted_at    timestamptz NULL,
    deleted_by    uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_listings_seller_idempotency
    ON public.listings (seller_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL AND is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_listings_seller_status
    ON public.listings (seller_id, status, created_at DESC)
    WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_listings_status_expires
    ON public.listings (status, expires_at)
    WHERE status = 'Approved' AND expires_at IS NOT NULL AND is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_listings_feed_geo_cat
    ON public.listings (status, governorate_id, district_id, category_id, created_at DESC)
    WHERE status = 'Approved' AND is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_listing_photos_listing_order
    ON public.listing_photos (listing_id, sort_order)
    WHERE is_deleted = false;
