-- Incremental migration 0002: Extend users with phone/WhatsApp, account type (Individual/Merchant),
-- merchant verification badge, and ban governance fields for Jadded Sprint 1.

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS phone_number         varchar(20) NULL,
    ADD COLUMN IF NOT EXISTS is_phone_verified    boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS account_type         varchar(32) NOT NULL DEFAULT 'Individual',
    ADD COLUMN IF NOT EXISTS showroom_name        varchar(160) NULL,
    ADD COLUMN IF NOT EXISTS is_verified_merchant boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS merchant_verified_at timestamptz NULL,
    ADD COLUMN IF NOT EXISTS is_banned            boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS ban_reason           varchar(500) NULL,
    ADD COLUMN IF NOT EXISTS banned_at            timestamptz NULL;

ALTER TABLE public.users
    DROP CONSTRAINT IF EXISTS users_account_type_check;

ALTER TABLE public.users
    ADD CONSTRAINT users_account_type_check CHECK (account_type IN ('Individual', 'Merchant'));

CREATE INDEX IF NOT EXISTS ix_users_account_type_verified
    ON public.users (account_type, is_verified_merchant)
    WHERE is_deleted = false;
