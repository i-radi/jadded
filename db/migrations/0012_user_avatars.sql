-- Incremental migration 0012: Optional profile photo (avatar) for users.
-- avatar_storage_key is the object key in file storage (avatars/{userId}/{file});
-- avatar_url is the public URL (storage public base) or the relative /api/auth/avatars/... fallback path.

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS avatar_storage_key varchar(512) NULL,
    ADD COLUMN IF NOT EXISTS avatar_url         varchar(1024) NULL;
