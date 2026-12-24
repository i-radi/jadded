-- Incremental migration 0014: Free launch mode (STORY-055). Paid plans are off by default; active-listing
-- limits and duration come from the account type. All editable in the Admin Portal. Idempotent.

INSERT INTO public.app_settings (key, value_json, updated_at)
VALUES
    ('Subscriptions.PaidPlansEnabled',       '{"value":false}'::jsonb,  now()),
    ('Listings.FreeLimitIndividual',         '{"value":5}'::jsonb,      now()),
    ('Listings.FreeLimitMerchant',           '{"value":3}'::jsonb,      now()),
    ('Listings.FreeDurationDays',            '{"value":30}'::jsonb,     now()),
    ('Discovery.IndividualsOnlyDefault',     '{"value":false}'::jsonb,  now())
ON CONFLICT (key) DO NOTHING;
