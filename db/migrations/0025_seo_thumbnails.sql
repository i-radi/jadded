-- Incremental migration 0025: listing photo thumbnails and slug redirects (STORY-059). Idempotent.

-- 1. One 640 px thumbnail per photo. NULL means none yet: the thumbnail-backfill job fills old rows.
ALTER TABLE public.listing_photos
    ADD COLUMN IF NOT EXISTS thumbnail_storage_key varchar(512) NULL;

ALTER TABLE public.listing_photos
    ADD COLUMN IF NOT EXISTS thumbnail_url varchar(1024) NULL;

ALTER TABLE public.listing_photos
    ADD COLUMN IF NOT EXISTS thumbnail_size_bytes bigint NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS ix_listing_photos_thumbnail_pending
    ON public.listing_photos (created_at)
    WHERE thumbnail_storage_key IS NULL AND is_deleted = false;

-- 2. Old category and district slugs, so renamed landing pages redirect.
CREATE TABLE IF NOT EXISTS public.slug_redirects (
    id           uuid PRIMARY KEY,
    entity_type  varchar(16) NOT NULL,
    old_slug     varchar(120) NOT NULL,
    entity_id    uuid NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_slug_redirects_type_slug
    ON public.slug_redirects (entity_type, lower(old_slug));
