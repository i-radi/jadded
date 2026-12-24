-- Incremental migration 0010: Discovery feed counters and boost expiry on listings, buyer favorites,
-- and subscription plans + user subscriptions so the feed can rank by PriorityWeight
-- (STORY-021, STORY-022, STORY-023, STORY-024, STORY-029). Plan endpoints, checkout and quota
-- changes arrive with Sprint 7; this migration only creates and seeds the tables.

ALTER TABLE public.listings
    ADD COLUMN IF NOT EXISTS featured_until       timestamptz NULL,
    ADD COLUMN IF NOT EXISTS view_count           integer NOT NULL DEFAULT 0
        CONSTRAINT listings_view_count_check CHECK (view_count >= 0),
    ADD COLUMN IF NOT EXISTS phone_click_count    integer NOT NULL DEFAULT 0
        CONSTRAINT listings_phone_click_count_check CHECK (phone_click_count >= 0),
    ADD COLUMN IF NOT EXISTS whatsapp_click_count integer NOT NULL DEFAULT 0
        CONSTRAINT listings_whatsapp_click_count_check CHECK (whatsapp_click_count >= 0);

CREATE INDEX IF NOT EXISTS ix_listings_feed_geo_cat_price
    ON public.listings (status, governorate_id, district_id, category_id, price_egp)
    WHERE status = 'Approved' AND is_deleted = false;

-- Unfavoriting deletes the row physically, so is_deleted stays false for every stored row.
CREATE TABLE IF NOT EXISTS public.listing_favorites (
    user_id     uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    listing_id  uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    created_by  uuid NULL,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    updated_by  uuid NULL,
    is_deleted  boolean NOT NULL DEFAULT false,
    deleted_at  timestamptz NULL,
    deleted_by  uuid NULL,
    CONSTRAINT listing_favorites_pkey PRIMARY KEY (user_id, listing_id)
);

CREATE INDEX IF NOT EXISTS ix_listing_favorites_user_created
    ON public.listing_favorites (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_listing_favorites_listing
    ON public.listing_favorites (listing_id);

CREATE TABLE IF NOT EXISTS public.subscription_plans (
    id                         uuid PRIMARY KEY,
    code                       varchar(32) NOT NULL
                               CONSTRAINT subscription_plans_code_check CHECK (code IN ('starter','home_refresh','full_move','pro_unlimited')),
    name_ar                    varchar(80) NOT NULL,
    name_en                    varchar(80) NOT NULL,
    max_active_listings        integer NULL
                               CONSTRAINT subscription_plans_max_active_check CHECK (max_active_listings IS NULL OR max_active_listings > 0),
    listing_duration_days      integer NOT NULL DEFAULT 30
                               CONSTRAINT subscription_plans_duration_check CHECK (listing_duration_days > 0),
    monthly_price_egp          numeric(12,2) NOT NULL DEFAULT 0
                               CONSTRAINT subscription_plans_price_check CHECK (monthly_price_egp >= 0),
    priority_weight            integer NOT NULL DEFAULT 0
                               CONSTRAINT subscription_plans_priority_check CHECK (priority_weight >= 0),
    featured_boosts_per_month  integer NOT NULL DEFAULT 0
                               CONSTRAINT subscription_plans_boosts_check CHECK (featured_boosts_per_month >= 0),
    is_active                  boolean NOT NULL DEFAULT true,
    created_at                 timestamptz NOT NULL DEFAULT now(),
    created_by                 uuid NULL,
    updated_at                 timestamptz NOT NULL DEFAULT now(),
    updated_by                 uuid NULL,
    is_deleted                 boolean NOT NULL DEFAULT false,
    deleted_at                 timestamptz NULL,
    deleted_by                 uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_subscription_plans_code
    ON public.subscription_plans (code)
    WHERE is_deleted = false;

CREATE TABLE IF NOT EXISTS public.user_subscriptions (
    id                       uuid PRIMARY KEY,
    user_id                  uuid NOT NULL REFERENCES public.users(id),
    plan_id                  uuid NOT NULL REFERENCES public.subscription_plans(id),
    status                   varchar(32) NOT NULL DEFAULT 'PendingPayment'
                             CONSTRAINT user_subscriptions_status_check CHECK (status IN ('PendingPayment','Active','Expired','Cancelled')),
    starts_at                timestamptz NOT NULL,
    ends_at                  timestamptz NOT NULL,
    payment_method           varchar(32) NOT NULL DEFAULT 'Free'
                             CONSTRAINT user_subscriptions_payment_method_check CHECK (payment_method IN ('Free','Paymob','Kashier','InstaPay','VodafoneCash')),
    external_transaction_id  varchar(128) NULL,
    created_at               timestamptz NOT NULL DEFAULT now(),
    created_by               uuid NULL,
    updated_at               timestamptz NOT NULL DEFAULT now(),
    updated_by               uuid NULL,
    is_deleted               boolean NOT NULL DEFAULT false,
    deleted_at               timestamptz NULL,
    deleted_by               uuid NULL,
    CONSTRAINT user_subscriptions_period_check CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS ix_user_subscriptions_user_status_ends
    ON public.user_subscriptions (user_id, status, ends_at)
    WHERE is_deleted = false;

-- Seed the 4 plans. Listing durations follow the BRD (30 / 45 / 45 days); the BRD states none for
-- pro_unlimited, so it takes the 30-day default.
INSERT INTO public.subscription_plans
    (id, code, name_ar, name_en, max_active_listings, listing_duration_days, monthly_price_egp, priority_weight, featured_boosts_per_month, is_active)
VALUES
    ('40000000-0000-0000-0000-000000000001', 'starter',       'بداية',    'Starter',       1,    30, 0.00,    0, 0, true),
    ('40000000-0000-0000-0000-000000000002', 'home_refresh',  'توضيب',    'Home Refresh',  5,    45, 150.00,  1, 0, true),
    ('40000000-0000-0000-0000-000000000003', 'full_move',     'عِزال',     'Full Move',     20,   45, 450.00,  2, 2, true),
    ('40000000-0000-0000-0000-000000000004', 'pro_unlimited', 'سوبر بيت', 'Pro Unlimited', NULL, 30, 1200.00, 3, 0, true)
ON CONFLICT DO NOTHING;
