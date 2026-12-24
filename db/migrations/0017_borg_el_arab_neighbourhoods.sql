-- Incremental migration 0017: Borg El Arab neighbourhoods (STORY-046).
-- Alexandria order afterwards: the nine neighbourhoods (1-9), the general Borg El Arab row (10), then the rest.
-- Coordinates are approximate; the Admin corrects them from /admin/geo.

-- The old single row is kept (listings and waitlist rows point at it), renamed, and moved after the neighbourhoods.
-- Guarded by the first new row so a second run neither shifts again nor overwrites later Admin edits.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.districts WHERE id = '21000000-0000-0000-0001-000000000101') THEN
        UPDATE public.districts
        SET display_order = display_order + 10,
            updated_at = now()
        WHERE governorate_id = '20000000-0000-0000-0000-000000000001'
          AND id <> '21000000-0000-0000-0001-000000000033';

        UPDATE public.districts
        SET name_ar = 'برج العرب الجديدة (عام)',
            name_en = 'New Borg El Arab (general)',
            display_order = 10,
            updated_at = now()
        WHERE id = '21000000-0000-0000-0001-000000000033';
    END IF;
END $$;

INSERT INTO public.districts
    (id, governorate_id, name_ar, name_en, slug, latitude, longitude, is_active, display_order)
VALUES
    ('21000000-0000-0000-0001-000000000101', '20000000-0000-0000-0000-000000000001', 'الحي الأول', 'First District', 'borg-first-district', 30.895000, 29.580000, true, 1),
    ('21000000-0000-0000-0001-000000000102', '20000000-0000-0000-0000-000000000001', 'الحي الثاني', 'Second District', 'borg-second-district', 30.885000, 29.565000, true, 2),
    ('21000000-0000-0000-0001-000000000103', '20000000-0000-0000-0000-000000000001', 'الـ 14 عمارة', 'The 14 Buildings', 'borg-14-buildings', 30.900000, 29.595000, true, 3),
    ('21000000-0000-0000-0001-000000000104', '20000000-0000-0000-0000-000000000001', 'الـ 1800', 'El 1800', 'borg-el-1800', 30.870000, 29.575000, true, 4),
    ('21000000-0000-0000-0001-000000000105', '20000000-0000-0000-0000-000000000001', 'الـ 1200', 'El 1200', 'borg-el-1200', 30.876000, 29.600000, true, 5),
    ('21000000-0000-0000-0001-000000000106', '20000000-0000-0000-0000-000000000001', 'ابني بيتك', 'Ebny Beitak', 'borg-ebny-beitak', 30.855000, 29.550000, true, 6),
    ('21000000-0000-0000-0001-000000000107', '20000000-0000-0000-0000-000000000001', 'مساكن الجيش', 'Army Housing', 'borg-army-housing', 30.908000, 29.570000, true, 7),
    ('21000000-0000-0000-0001-000000000108', '20000000-0000-0000-0000-000000000001', 'برج العرب القديم', 'Old Borg El Arab', 'old-borg-el-arab', 30.917000, 29.533000, true, 8),
    ('21000000-0000-0000-0001-000000000109', '20000000-0000-0000-0000-000000000001', 'بهيج', 'Bahig', 'bahig', 30.933000, 29.600000, true, 9)
ON CONFLICT DO NOTHING;
