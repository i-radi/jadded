-- Incremental migration 0015: listing lifecycle (STORY-048). Records why a listing was rejected (only
-- moderation rejections can be resubmitted) and when the expiry reminder was sent. listings.sold_at
-- already exists since 0007. Idempotent.

ALTER TABLE public.listings
    ADD COLUMN IF NOT EXISTS rejection_source text NULL,
    ADD COLUMN IF NOT EXISTS expiry_reminder_sent_at timestamptz NULL;

ALTER TABLE public.listings DROP CONSTRAINT IF EXISTS listings_rejection_source_check;
ALTER TABLE public.listings ADD CONSTRAINT listings_rejection_source_check
    CHECK (rejection_source IN ('moderation','takedown','reports','ban'));

UPDATE public.listings l
SET rejection_source = CASE
        WHEN l.moderation_note = 'Account banned' THEN 'ban'
        WHEN EXISTS (SELECT 1 FROM public.listing_reports r
                     WHERE r.listing_id = l.id AND r.status = 'Upheld') THEN 'reports'
        ELSE 'moderation'
    END
WHERE l.status = 'Rejected' AND l.rejection_source IS NULL;
