-- Incremental migration 0026: Arabic-normalised search and view de-duplication (STORY-061). Idempotent.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. The same rules as ArabicSearchText.Normalize in the API, in the same order. A change to them needs a
--    new migration that replaces this function and back-fills again.
CREATE OR REPLACE FUNCTION public.jadded_normalize(input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
    SELECT replace(replace(replace(replace(replace(replace(replace(replace(
        btrim(regexp_replace(
            translate(
                regexp_replace(
                    lower(coalesce(input, '')),
                    -- diacritics, tatweel and zero-width characters
                    '[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F]', '', 'g'),
                -- alef forms, alef maqsura / Persian yeh, teh marbuta, waw and yeh with hamza, Persian kaf,
                -- then Arabic-Indic and Persian digits
                E'\u0623\u0625\u0622\u0671\u0649\u06CC\u0629\u0624\u0626\u06A9\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9',
                E'\u0627\u0627\u0627\u0627\u064A\u064A\u0647\u0648\u064A\u064301234567890123456789'),
            '[\u0009-\u000D\u0020\u0085\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]+', ' ', 'g'), ' '),
        -- colloquial product spellings
        'تلاج', 'ثلاج'),
        'اتاث', 'اثاث'),
        'تليفزيون', 'تلفزيون'),
        'تلفيزيون', 'تلفزيون'),
        'بوتجاز', 'بوتاجاز'),
        'ميكرويف', 'ميكروويف'),
        'مكرويف', 'ميكروويف'),
        'مكروويف', 'ميكروويف')
$$;

-- What a listing is found by.
CREATE OR REPLACE FUNCTION public.jadded_listing_search_text(
    title text, description text, attributes jsonb, category uuid)
RETURNS text
LANGUAGE sql
STABLE
AS $$
    SELECT public.jadded_normalize(concat_ws(' ',
        title,
        description,
        attributes ->> 'brand',
        attributes ->> 'brandOrMaterial',
        c.name_ar,
        c.name_en,
        p.name_ar,
        p.name_en))
    FROM (SELECT 1) AS one
    LEFT JOIN public.categories c ON c.id = category
    LEFT JOIN public.categories p ON p.id = c.parent_id
$$;

ALTER TABLE public.listings
    ADD COLUMN IF NOT EXISTS search_text text NOT NULL DEFAULT '';

-- 2. Kept current by the database, so no write path can forget it.
CREATE OR REPLACE FUNCTION public.jadded_listings_search_text()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.search_text := public.jadded_listing_search_text(NEW.title, NEW.description, NEW.attributes_json, NEW.category_id);
    RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS trg_listings_search_text ON public.listings;
CREATE TRIGGER trg_listings_search_text
    BEFORE INSERT OR UPDATE OF title, description, attributes_json, category_id ON public.listings
    FOR EACH ROW EXECUTE FUNCTION public.jadded_listings_search_text();

CREATE OR REPLACE FUNCTION public.jadded_categories_search_text()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE public.listings
    SET search_text = public.jadded_listing_search_text(title, description, attributes_json, category_id)
    WHERE category_id = NEW.id
       OR category_id IN (SELECT id FROM public.categories WHERE parent_id = NEW.id);
    RETURN NULL;
END
$$;

DROP TRIGGER IF EXISTS trg_categories_search_text ON public.categories;
CREATE TRIGGER trg_categories_search_text
    AFTER UPDATE OF name_ar, name_en, parent_id ON public.categories
    FOR EACH ROW
    WHEN (OLD.name_ar IS DISTINCT FROM NEW.name_ar
          OR OLD.name_en IS DISTINCT FROM NEW.name_en
          OR OLD.parent_id IS DISTINCT FROM NEW.parent_id)
    EXECUTE FUNCTION public.jadded_categories_search_text();

-- Back-fill, deleted listings included. Only rows that differ are written.
UPDATE public.listings
SET search_text = public.jadded_listing_search_text(title, description, attributes_json, category_id)
WHERE search_text IS DISTINCT FROM public.jadded_listing_search_text(title, description, attributes_json, category_id);

CREATE INDEX IF NOT EXISTS ix_listings_search_trgm
    ON public.listings USING gin (search_text gin_trgm_ops)
    WHERE is_deleted = false;

-- 3. View de-duplication. Only salted hashes are stored, for a day.
CREATE TABLE IF NOT EXISTS public.view_salts (
    day   date PRIMARY KEY,
    salt  bytea NOT NULL
);

CREATE TABLE IF NOT EXISTS public.listing_view_marks (
    listing_id   uuid NOT NULL,
    viewer_hash  char(64) NOT NULL,
    viewed_at    timestamptz NOT NULL,
    PRIMARY KEY (listing_id, viewer_hash)
);

CREATE INDEX IF NOT EXISTS ix_listing_view_marks_viewed_at
    ON public.listing_view_marks (viewed_at);
