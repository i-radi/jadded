-- Incremental migration 0021: security hardening (STORY-056). Idempotent.

-- 1. One stored form per phone number: trimmed, ASCII digits, +20 prefix.
--    U+0660..U+0669 are Arabic-Indic digits and U+06F0..U+06F9 Persian digits.
UPDATE public.users
SET phone_number = NULLIF(
        translate(
            btrim(phone_number, E' \t\r\n'),
            U&'\0660\0661\0662\0663\0664\0665\0666\0667\0668\0669\06F0\06F1\06F2\06F3\06F4\06F5\06F6\06F7\06F8\06F9',
            '01234567890123456789'),
        '')
WHERE phone_number IS NOT NULL
  AND phone_number IS DISTINCT FROM NULLIF(
        translate(
            btrim(phone_number, E' \t\r\n'),
            U&'\0660\0661\0662\0663\0664\0665\0666\0667\0668\0669\06F0\06F1\06F2\06F3\06F4\06F5\06F6\06F7\06F8\06F9',
            '01234567890123456789'),
        '');

-- Only values that are a valid local Egyptian mobile are rewritten; anything else is left as it is.
UPDATE public.users
SET phone_number = '+20' || CASE WHEN left(phone_number, 1) = '0' THEN substr(phone_number, 2) ELSE phone_number END
WHERE phone_number ~ '^0?1[0125][0-9]{8}$';

-- 2. Free duplicated numbers: a banned account keeps its number (so it cannot be registered again),
--    otherwise the oldest verified account does. Between several banned holders of one number only one
--    can keep it, because of the unique index below; the number stays taken either way.
WITH ranked AS (
    SELECT id,
           phone_number,
           row_number() OVER (
               PARTITION BY phone_number
               ORDER BY is_banned DESC, is_phone_verified DESC, is_email_verified DESC, created_at ASC, id ASC) AS position
    FROM public.users
    WHERE is_deleted = false AND phone_number IS NOT NULL
), cleared AS (
    UPDATE public.users AS u
    SET phone_number = NULL,
        is_phone_verified = false
    FROM ranked AS r
    WHERE u.id = r.id AND r.position > 1
    RETURNING u.id, right(r.phone_number, 3) AS last_digits
)
INSERT INTO public.audit_log (id, actor_id, action, target, old_value)
SELECT gen_random_uuid(),
       '00000000-0000-0000-0000-000000000000'::uuid,
       'PHONE_CLEARED_DUPLICATE',
       'user:' || id::text,
       last_digits
FROM cleared;

-- 3. From now on one number belongs to at most one non-deleted account.
CREATE UNIQUE INDEX IF NOT EXISTS ux_users_phone_active
    ON public.users (phone_number)
    WHERE is_deleted = false AND phone_number IS NOT NULL;

-- 4. Failed-attempt counters.
CREATE TABLE IF NOT EXISTS public.auth_throttles (
    key_hash       varchar(64) PRIMARY KEY,
    scope          varchar(32) NOT NULL,
    failed_count   int NOT NULL,
    last_failed_at timestamptz NOT NULL,
    blocked_until  timestamptz NULL
);

CREATE INDEX IF NOT EXISTS ix_auth_throttles_last_failed_at
    ON public.auth_throttles (last_failed_at);

-- 5. Stored files waiting to be deleted.
CREATE TABLE IF NOT EXISTS public.pending_file_deletions (
    id          uuid PRIMARY KEY,
    storage_key varchar(512) NOT NULL,
    is_prefix   boolean NOT NULL,
    not_before  timestamptz NOT NULL,
    attempts    int NOT NULL DEFAULT 0,
    last_error  varchar(500) NULL,
    created_at  timestamptz NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_pending_file_deletions_storage_key
    ON public.pending_file_deletions (storage_key);

-- 6. Payment proofs are only reachable through the authenticated API route.
UPDATE public.manual_payment_proofs
SET screenshot_url = '/api/subscriptions/manual-proof/screenshot/' || substr(screenshot_storage_key, length('payment-proofs/') + 1)
WHERE screenshot_storage_key LIKE 'payment-proofs/%'
  AND screenshot_url IS DISTINCT FROM
      '/api/subscriptions/manual-proof/screenshot/' || substr(screenshot_storage_key, length('payment-proofs/') + 1);

-- 7. Accounts deleted before this release: forget their attribution and queue their files.
UPDATE public.users
SET signup_utm_source = NULL,
    signup_utm_medium = NULL,
    signup_utm_campaign = NULL,
    signup_utm_content = NULL,
    signup_referrer_host = NULL,
    signup_landing_path = NULL
WHERE is_deleted = true
  AND (signup_utm_source IS NOT NULL
       OR signup_utm_medium IS NOT NULL
       OR signup_utm_campaign IS NOT NULL
       OR signup_utm_content IS NOT NULL
       OR signup_referrer_host IS NOT NULL
       OR signup_landing_path IS NOT NULL);

-- Files of a seller with an open report are kept for 30 days as evidence.
INSERT INTO public.pending_file_deletions (id, storage_key, is_prefix, not_before, attempts, created_at)
SELECT gen_random_uuid(),
       folder.name || '/' || replace(u.id::text, '-', '') || '/',
       true,
       now() + CASE WHEN EXISTS (
                        SELECT 1
                        FROM public.listing_reports AS r
                        JOIN public.listings AS l ON l.id = r.listing_id
                        WHERE l.seller_id = u.id AND r.status = 'Open' AND r.is_deleted = false)
                    THEN interval '30 days'
                    ELSE interval '0' END,
       0,
       now()
FROM public.users AS u
CROSS JOIN (VALUES ('listings'), ('avatars'), ('payment-proofs')) AS folder(name)
WHERE u.is_deleted = true
ON CONFLICT (storage_key) DO NOTHING;
