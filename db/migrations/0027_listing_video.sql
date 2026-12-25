-- Incremental migration 0027: working-proof listing video (STORY-038). Idempotent.

-- 1. Which categories may carry a video. The list is applied only when the column is created, so running
--    this again never undoes what an Admin switched off since.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'categories' AND column_name = 'allows_video')
    THEN
        ALTER TABLE public.categories ADD COLUMN allows_video boolean NOT NULL DEFAULT false;
        UPDATE public.categories
        SET allows_video = true
        WHERE slug IN (
            'refrigerators', 'deep-freezers', 'washing-machines', 'dishwashers', 'cookers-stoves',
            'built-in-ovens', 'air-conditioners', 'water-heaters', 'tvs-screens', 'microwaves',
            'vacuum-cleaners', 'fans', 'heaters', 'blenders-processors', 'kettles-coffee-makers',
            'irons', 'air-fryers');
    END IF;
END
$$;

-- 2. An upload exists before its listing, so videos are tracked in their own table.
CREATE TABLE IF NOT EXISTS public.listing_videos (
    id                uuid PRIMARY KEY,
    owner_id          uuid NOT NULL,
    listing_id        uuid NULL,
    storage_key       varchar(512) NOT NULL,
    content_type      varchar(64) NOT NULL,
    size_bytes        bigint NOT NULL DEFAULT 0,
    duration_seconds  numeric(6,2) NOT NULL,
    removed_at        timestamptz NULL,
    removed_reason    varchar(500) NULL,
    created_at        timestamptz NOT NULL DEFAULT now(),
    created_by        uuid NULL,
    updated_at        timestamptz NOT NULL DEFAULT now(),
    updated_by        uuid NULL,
    is_deleted        boolean NOT NULL DEFAULT false,
    deleted_at        timestamptz NULL,
    deleted_by        uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_listing_videos_storage_key
    ON public.listing_videos (storage_key);

-- One current video per listing.
CREATE UNIQUE INDEX IF NOT EXISTS ux_listing_videos_current
    ON public.listing_videos (listing_id)
    WHERE removed_at IS NULL AND is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_listing_videos_owner_created
    ON public.listing_videos (owner_id, created_at);

-- 3. Limits the Admin can change.
INSERT INTO public.app_settings (key, value_json, updated_at)
VALUES
    ('Listings.VideoMaxSeconds', '{"value":30}'::jsonb, now()),
    ('Listings.VideoMaxMb',      '{"value":25}'::jsonb, now())
ON CONFLICT (key) DO NOTHING;
