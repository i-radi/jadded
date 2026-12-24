-- Incremental migration 0011: Subscription purchase lifecycle, manual payment proofs, listing boosts,
-- device push tokens and the app_settings behind Launch Promo, payments and WhatsApp OTP
-- (STORY-025, STORY-026, STORY-027, STORY-028, STORY-006).

ALTER TABLE public.user_subscriptions
    ADD COLUMN IF NOT EXISTS amount_egp              numeric(12,2) NOT NULL DEFAULT 0
        CONSTRAINT user_subscriptions_amount_check CHECK (amount_egp >= 0),
    ADD COLUMN IF NOT EXISTS activated_at            timestamptz NULL,
    ADD COLUMN IF NOT EXISTS expiry_reminder_sent_at timestamptz NULL,
    ADD COLUMN IF NOT EXISTS expired_notified_at     timestamptz NULL;

-- One provider transaction can pay for one subscription only (webhook replays stay no-ops).
CREATE UNIQUE INDEX IF NOT EXISTS ux_user_subscriptions_external_transaction
    ON public.user_subscriptions (external_transaction_id)
    WHERE external_transaction_id IS NOT NULL AND is_deleted = false;

CREATE TABLE IF NOT EXISTS public.manual_payment_proofs (
    id                      uuid PRIMARY KEY,
    user_id                 uuid NOT NULL REFERENCES public.users(id),
    subscription_id         uuid NOT NULL REFERENCES public.user_subscriptions(id),
    plan_id                 uuid NOT NULL REFERENCES public.subscription_plans(id),
    method                  varchar(32) NOT NULL
                            CONSTRAINT manual_payment_proofs_method_check CHECK (method IN ('InstaPay','VodafoneCash')),
    amount_egp              numeric(12,2) NOT NULL
                            CONSTRAINT manual_payment_proofs_amount_check CHECK (amount_egp >= 0),
    reference_number        varchar(64) NOT NULL,
    screenshot_storage_key  varchar(512) NOT NULL,
    screenshot_url          varchar(1024) NOT NULL,
    status                  varchar(32) NOT NULL DEFAULT 'Pending'
                            CONSTRAINT manual_payment_proofs_status_check CHECK (status IN ('Pending','Approved','Rejected')),
    admin_note              varchar(1000) NULL,
    reviewed_by_admin_id    uuid NULL REFERENCES public.users(id),
    reviewed_at             timestamptz NULL,
    created_at              timestamptz NOT NULL DEFAULT now(),
    created_by              uuid NULL,
    updated_at              timestamptz NOT NULL DEFAULT now(),
    updated_by              uuid NULL,
    is_deleted              boolean NOT NULL DEFAULT false,
    deleted_at              timestamptz NULL,
    deleted_by              uuid NULL
);

-- A transfer reference can back one live proof only; a Rejected proof frees it for resubmission.
CREATE UNIQUE INDEX IF NOT EXISTS ux_manual_payment_proofs_reference
    ON public.manual_payment_proofs (lower(reference_number))
    WHERE status IN ('Pending','Approved') AND is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_manual_payment_proofs_status_created
    ON public.manual_payment_proofs (status, created_at ASC)
    WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_manual_payment_proofs_user_status
    ON public.manual_payment_proofs (user_id, status)
    WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_manual_payment_proofs_subscription
    ON public.manual_payment_proofs (subscription_id)
    WHERE is_deleted = false;

CREATE TABLE IF NOT EXISTS public.listing_boosts (
    id               uuid PRIMARY KEY,
    listing_id       uuid NOT NULL REFERENCES public.listings(id),
    user_id          uuid NOT NULL REFERENCES public.users(id),
    subscription_id  uuid NOT NULL REFERENCES public.user_subscriptions(id),
    starts_at        timestamptz NOT NULL,
    ends_at          timestamptz NOT NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    created_by       uuid NULL,
    updated_at       timestamptz NOT NULL DEFAULT now(),
    updated_by       uuid NULL,
    is_deleted       boolean NOT NULL DEFAULT false,
    deleted_at       timestamptz NULL,
    deleted_by       uuid NULL,
    CONSTRAINT listing_boosts_period_check CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS ix_listing_boosts_subscription
    ON public.listing_boosts (subscription_id)
    WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_listing_boosts_listing_ends
    ON public.listing_boosts (listing_id, ends_at)
    WHERE is_deleted = false;

-- Push tokens are deleted physically (sign-out, account deletion, ban, invalid token), so is_deleted
-- stays false for every stored row.
CREATE TABLE IF NOT EXISTS public.device_push_tokens (
    id            uuid PRIMARY KEY,
    user_id       uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token         varchar(255) NOT NULL,
    platform      varchar(16) NOT NULL
                  CONSTRAINT device_push_tokens_platform_check CHECK (platform IN ('ios','android')),
    last_seen_at  timestamptz NOT NULL DEFAULT now(),
    created_at    timestamptz NOT NULL DEFAULT now(),
    created_by    uuid NULL,
    updated_at    timestamptz NOT NULL DEFAULT now(),
    updated_by    uuid NULL,
    is_deleted    boolean NOT NULL DEFAULT false,
    deleted_at    timestamptz NULL,
    deleted_by    uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_device_push_tokens_token
    ON public.device_push_tokens (token);

CREATE INDEX IF NOT EXISTS ix_device_push_tokens_user
    ON public.device_push_tokens (user_id);

INSERT INTO public.app_settings (key, value_json, updated_at)
VALUES
    ('Subscriptions.LaunchPromoEnabled',          '{"value":false}'::jsonb,              now()),
    ('Subscriptions.LaunchPromoPlanCode',         '{"value":"home_refresh"}'::jsonb,     now()),
    ('Subscriptions.LaunchPromoEndsAt',           '{"value":null}'::jsonb,               now()),
    ('Subscriptions.SingleBoostPriceEgp',         '{"value":50}'::jsonb,                 now()),
    ('Auth.RequireWhatsAppOtpOnFirstListing',     '{"value":false}'::jsonb,              now()),
    ('Payment.InstaPayAddress',                   '{"value":""}'::jsonb,                 now()),
    ('Payment.InstaPayBeneficiary',               '{"value":""}'::jsonb,                 now()),
    ('Payment.VodafoneCashNumber',                '{"value":""}'::jsonb,                 now()),
    ('Payment.ManualReviewSlaTextAr',             '{"value":"خلال ٢–١٢ ساعة"}'::jsonb,    now()),
    ('Payment.ManualReviewSlaTextEn',             '{"value":"Within 2–12 hours"}'::jsonb, now())
ON CONFLICT (key) DO NOTHING;
