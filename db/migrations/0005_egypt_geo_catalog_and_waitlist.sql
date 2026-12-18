-- Incremental migration 0005: Egypt 27 governorates, districts, full 33-district Alexandria seed, and geo_waitlist (STORY-008).

CREATE TABLE IF NOT EXISTS public.governorates (
    id             uuid PRIMARY KEY,
    name_ar        varchar(120) NOT NULL,
    name_en        varchar(120) NOT NULL,
    slug           varchar(120) NOT NULL,
    latitude       numeric(9,6) NOT NULL,
    longitude      numeric(9,6) NOT NULL,
    is_active      boolean NOT NULL DEFAULT false,
    display_order  integer NOT NULL DEFAULT 100,
    created_at     timestamptz NOT NULL DEFAULT now(),
    created_by     uuid NULL,
    updated_at     timestamptz NOT NULL DEFAULT now(),
    updated_by     uuid NULL,
    is_deleted     boolean NOT NULL DEFAULT false,
    deleted_at     timestamptz NULL,
    deleted_by     uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_governorates_slug_active
    ON public.governorates (lower(slug))
    WHERE is_deleted = false;

CREATE TABLE IF NOT EXISTS public.districts (
    id              uuid PRIMARY KEY,
    governorate_id  uuid NOT NULL REFERENCES public.governorates(id),
    name_ar         varchar(120) NOT NULL,
    name_en         varchar(120) NOT NULL,
    slug            varchar(120) NOT NULL,
    latitude        numeric(9,6) NOT NULL,
    longitude       numeric(9,6) NOT NULL,
    is_active       boolean NOT NULL DEFAULT false,
    display_order   integer NOT NULL DEFAULT 100,
    created_at      timestamptz NOT NULL DEFAULT now(),
    created_by      uuid NULL,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    updated_by      uuid NULL,
    is_deleted      boolean NOT NULL DEFAULT false,
    deleted_at      timestamptz NULL,
    deleted_by      uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_districts_gov_slug_active
    ON public.districts (governorate_id, lower(slug))
    WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_districts_governorate_active
    ON public.districts (governorate_id, is_active)
    WHERE is_deleted = false;

CREATE TABLE IF NOT EXISTS public.geo_waitlist (
    id              uuid PRIMARY KEY,
    governorate_id  uuid NOT NULL REFERENCES public.governorates(id),
    district_id     uuid NULL REFERENCES public.districts(id),
    user_id         uuid NULL REFERENCES public.users(id),
    phone_number    varchar(20) NULL,
    email           varchar(256) NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    created_by      uuid NULL,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    updated_by      uuid NULL,
    is_deleted      boolean NOT NULL DEFAULT false,
    deleted_at      timestamptz NULL,
    deleted_by      uuid NULL,
    CONSTRAINT geo_waitlist_contact_check CHECK (phone_number IS NOT NULL OR email IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS ix_geo_waitlist_governorate_id
    ON public.geo_waitlist (governorate_id)
    WHERE is_deleted = false;

CREATE UNIQUE INDEX IF NOT EXISTS ux_geo_waitlist_gov_phone_active
    ON public.geo_waitlist (governorate_id, phone_number)
    WHERE is_deleted = false AND phone_number IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_geo_waitlist_gov_email_active
    ON public.geo_waitlist (governorate_id, lower(email))
    WHERE is_deleted = false AND email IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_geo_waitlist_gov_user_active
    ON public.geo_waitlist (governorate_id, user_id)
    WHERE is_deleted = false AND user_id IS NOT NULL;

-- Seed all 27 Egyptian governorates (Alexandria active; 26 governorates inactive until launched)
INSERT INTO public.governorates (id, name_ar, name_en, slug, latitude, longitude, is_active, display_order)
VALUES
    ('20000000-0000-0000-0000-000000000001', 'الإسكندرية', 'Alexandria', 'alexandria', 31.200092, 29.918739, true, 1),
    ('20000000-0000-0000-0000-000000000002', 'القاهرة', 'Cairo', 'cairo', 30.044420, 31.235712, false, 2),
    ('20000000-0000-0000-0000-000000000003', 'الجيزة', 'Giza', 'giza', 30.013056, 31.208853, false, 3),
    ('20000000-0000-0000-0000-000000000004', 'القليوبية', 'Qalyubia', 'qalyubia', 30.459065, 31.178577, false, 4),
    ('20000000-0000-0000-0000-000000000005', 'الدقهلية', 'Dakahlia', 'dakahlia', 31.040948, 31.378470, false, 5),
    ('20000000-0000-0000-0000-000000000006', 'الشرقية', 'Sharqia', 'sharqia', 30.576538, 31.504065, false, 6),
    ('20000000-0000-0000-0000-000000000007', 'الغربية', 'Gharbia', 'gharbia', 30.786509, 31.000376, false, 7),
    ('20000000-0000-0000-0000-000000000008', 'البحيرة', 'Beheira', 'beheira', 31.037933, 30.472638, false, 8),
    ('20000000-0000-0000-0000-000000000009', 'المنوفية', 'Monufia', 'monufia', 30.550339, 31.010574, false, 9),
    ('20000000-0000-0000-0000-000000000010', 'كفر الشيخ', 'Kafr El Sheikh', 'kafr-el-sheikh', 31.110659, 30.938779, false, 10),
    ('20000000-0000-0000-0000-000000000011', 'دمياط', 'Damietta', 'damietta', 31.417540, 31.814444, false, 11),
    ('20000000-0000-0000-0000-000000000012', 'بورسعيد', 'Port Said', 'port-said', 31.265289, 32.301866, false, 12),
    ('20000000-0000-0000-0000-000000000013', 'الإسماعيلية', 'Ismailia', 'ismailia', 30.596492, 32.271459, false, 13),
    ('20000000-0000-0000-0000-000000000014', 'السويس', 'Suez', 'suez', 29.966834, 32.549807, false, 14),
    ('20000000-0000-0000-0000-000000000015', 'الفيوم', 'Faiyum', 'faiyum', 29.308402, 30.842850, false, 15),
    ('20000000-0000-0000-0000-000000000016', 'بني سويف', 'Beni Suef', 'beni-suef', 29.066127, 31.099385, false, 16),
    ('20000000-0000-0000-0000-000000000017', 'المنيا', 'Minya', 'minya', 28.087059, 30.761822, false, 17),
    ('20000000-0000-0000-0000-000000000018', 'أسيوط', 'Asyut', 'asyut', 27.178312, 31.185926, false, 18),
    ('20000000-0000-0000-0000-000000000019', 'سوهاج', 'Sohag', 'sohag', 26.559074, 31.695671, false, 19),
    ('20000000-0000-0000-0000-000000000020', 'قنا', 'Qena', 'qena', 26.155061, 32.716012, false, 20),
    ('20000000-0000-0000-0000-000000000021', 'الأقصر', 'Luxor', 'luxor', 25.687243, 32.639636, false, 21),
    ('20000000-0000-0000-0000-000000000022', 'أسوان', 'Aswan', 'aswan', 24.088938, 32.899829, false, 22),
    ('20000000-0000-0000-0000-000000000023', 'البحر الأحمر', 'Red Sea', 'red-sea', 27.257896, 33.811607, false, 23),
    ('20000000-0000-0000-0000-000000000024', 'الوادي الجديد', 'New Valley', 'new-valley', 25.439026, 30.558603, false, 24),
    ('20000000-0000-0000-0000-000000000025', 'مطروح', 'Matrouh', 'matrouh', 31.354344, 27.237316, false, 25),
    ('20000000-0000-0000-0000-000000000026', 'شمال سيناء', 'North Sinai', 'north-sinai', 31.132093, 33.803276, false, 26),
    ('20000000-0000-0000-0000-000000000027', 'جنوب سيناء', 'South Sinai', 'south-sinai', 28.241684, 33.617577, false, 27)
ON CONFLICT (id) DO NOTHING;

-- Seed all 33 Alexandria neighborhoods (active)
INSERT INTO public.districts (id, governorate_id, name_ar, name_en, slug, latitude, longitude, is_active, display_order)
VALUES
    ('21000000-0000-0000-0001-000000000001', '20000000-0000-0000-0000-000000000001', 'المنتزه', 'Montazah', 'montazah', 31.288600, 30.016900, true, 1),
    ('21000000-0000-0000-0001-000000000002', '20000000-0000-0000-0000-000000000001', 'المعمورة', 'Maamoura', 'maamoura', 31.295300, 30.032500, true, 2),
    ('21000000-0000-0000-0001-000000000003', '20000000-0000-0000-0000-000000000001', 'أبو قير', 'Abu Qir', 'abu-qir', 31.320400, 30.062800, true, 3),
    ('21000000-0000-0000-0001-000000000004', '20000000-0000-0000-0000-000000000001', 'المندرة', 'Mandara', 'mandara', 31.280800, 30.010800, true, 4),
    ('21000000-0000-0000-0001-000000000005', '20000000-0000-0000-0000-000000000001', 'العصافرة', 'Asafra', 'asafra', 31.272500, 29.999700, true, 5),
    ('21000000-0000-0000-0001-000000000006', '20000000-0000-0000-0000-000000000001', 'ميامي', 'Miami', 'miami', 31.265000, 29.990600, true, 6),
    ('21000000-0000-0000-0001-000000000007', '20000000-0000-0000-0000-000000000001', 'سيدي بشر', 'Sidi Bishr', 'sidi-bishr', 31.258600, 29.983900, true, 7),
    ('21000000-0000-0000-0001-000000000008', '20000000-0000-0000-0000-000000000001', 'فيكتوريا', 'Victoria', 'victoria', 31.245600, 29.984400, true, 8),
    ('21000000-0000-0000-0001-000000000009', '20000000-0000-0000-0000-000000000001', 'السيوف', 'Soyouf', 'soyouf', 31.236900, 29.990800, true, 9),
    ('21000000-0000-0000-0001-000000000010', '20000000-0000-0000-0000-000000000001', 'لوران', 'Laurent', 'laurent', 31.246400, 29.972200, true, 10),
    ('21000000-0000-0000-0001-000000000011', '20000000-0000-0000-0000-000000000001', 'سان ستيفانو', 'San Stefano', 'san-stefano', 31.245300, 29.966900, true, 11),
    ('21000000-0000-0000-0001-000000000012', '20000000-0000-0000-0000-000000000001', 'جليم', 'Glim', 'glim', 31.239200, 29.961700, true, 12),
    ('21000000-0000-0000-0001-000000000013', '20000000-0000-0000-0000-000000000001', 'زيزينيا', 'Zizinia', 'zizinia', 31.236100, 29.956900, true, 13),
    ('21000000-0000-0000-0001-000000000014', '20000000-0000-0000-0000-000000000001', 'باكوس', 'Bakos', 'bakos', 31.227500, 29.968600, true, 14),
    ('21000000-0000-0000-0001-000000000015', '20000000-0000-0000-0000-000000000001', 'فلمنج', 'Fleming', 'fleming', 31.231400, 29.958900, true, 15),
    ('21000000-0000-0000-0001-000000000016', '20000000-0000-0000-0000-000000000001', 'رشدي', 'Roushdy', 'roushdy', 31.229200, 29.949700, true, 16),
    ('21000000-0000-0000-0001-000000000017', '20000000-0000-0000-0000-000000000001', 'كفر عبده', 'Kafr Abdo', 'kafr-abdo', 31.223600, 29.952200, true, 17),
    ('21000000-0000-0000-0001-000000000018', '20000000-0000-0000-0000-000000000001', 'سيدي جابر', 'Sidi Gaber', 'sidi-gaber', 31.223300, 29.944200, true, 18),
    ('21000000-0000-0000-0001-000000000019', '20000000-0000-0000-0000-000000000001', 'سموحة', 'Smouha', 'smouha', 31.213900, 29.943900, true, 19),
    ('21000000-0000-0000-0001-000000000020', '20000000-0000-0000-0000-000000000001', 'سبورتنج', 'Sporting', 'sporting', 31.216700, 29.935000, true, 20),
    ('21000000-0000-0000-0001-000000000021', '20000000-0000-0000-0000-000000000001', 'الإبراهيمية', 'Ibrahimia', 'ibrahimia', 31.212500, 29.928600, true, 21),
    ('21000000-0000-0000-0001-000000000022', '20000000-0000-0000-0000-000000000001', 'كامب شيزار', 'Camp Caesar', 'camp-caesar', 31.211100, 29.922200, true, 22),
    ('21000000-0000-0000-0001-000000000023', '20000000-0000-0000-0000-000000000001', 'الشاطبي', 'Shatby', 'shatby', 31.208900, 29.914400, true, 23),
    ('21000000-0000-0000-0001-000000000024', '20000000-0000-0000-0000-000000000001', 'الأزاريطة', 'Azarita', 'azarita', 31.204400, 29.908900, true, 24),
    ('21000000-0000-0000-0001-000000000025', '20000000-0000-0000-0000-000000000001', 'محطة الرمل', 'Raml Station', 'raml-station', 31.200800, 29.901900, true, 25),
    ('21000000-0000-0000-0001-000000000026', '20000000-0000-0000-0000-000000000001', 'المنشية', 'Mansheya', 'mansheya', 31.199200, 29.893600, true, 26),
    ('21000000-0000-0000-0001-000000000027', '20000000-0000-0000-0000-000000000001', 'محرم بك', 'Moharam Bek', 'moharam-bek', 31.190800, 29.912200, true, 27),
    ('21000000-0000-0000-0001-000000000028', '20000000-0000-0000-0000-000000000001', 'كرموز', 'Karmouz', 'karmouz', 31.186900, 29.896400, true, 28),
    ('21000000-0000-0000-0001-000000000029', '20000000-0000-0000-0000-000000000001', 'الورديان', 'Wardian', 'wardian', 31.180600, 29.878100, true, 29),
    ('21000000-0000-0000-0001-000000000030', '20000000-0000-0000-0000-000000000001', 'العجمي', 'Agami', 'agami', 31.095800, 29.760600, true, 30),
    ('21000000-0000-0000-0001-000000000031', '20000000-0000-0000-0000-000000000001', 'العامرية', 'Amreya', 'amreya', 31.015600, 29.795000, true, 31),
    ('21000000-0000-0000-0001-000000000032', '20000000-0000-0000-0000-000000000001', 'كينج مريوط', 'King Mariout', 'king-mariout', 30.996400, 29.761100, true, 32),
    ('21000000-0000-0000-0001-000000000033', '20000000-0000-0000-0000-000000000001', 'برج العرب الجديدة', 'New Borg El Arab', 'new-borg-el-arab', 30.880600, 29.588900, true, 33)
ON CONFLICT (id) DO NOTHING;

-- Seed major districts for the remaining 26 governorates (inactive until launched)
INSERT INTO public.districts (id, governorate_id, name_ar, name_en, slug, latitude, longitude, is_active, display_order)
VALUES
    -- Cairo (02)
    ('21000000-0000-0000-0002-000000000001', '20000000-0000-0000-0000-000000000002', 'مدينة نصر', 'Nasr City', 'nasr-city', 30.051100, 31.365600, false, 1),
    ('21000000-0000-0000-0002-000000000002', '20000000-0000-0000-0000-000000000002', 'المعادي', 'Maadi', 'maadi', 29.960200, 31.256900, false, 2),
    ('21000000-0000-0000-0002-000000000003', '20000000-0000-0000-0000-000000000002', 'مصر الجديدة', 'Heliopolis', 'heliopolis', 30.086600, 31.322500, false, 3),
    ('21000000-0000-0000-0002-000000000004', '20000000-0000-0000-0000-000000000002', 'التجمع الخامس', 'New Cairo', 'new-cairo', 30.007400, 31.491300, false, 4),
    ('21000000-0000-0000-0002-000000000005', '20000000-0000-0000-0000-000000000002', 'الزمالك', 'Zamalek', 'zamalek', 30.060900, 31.219700, false, 5),
    -- Giza (03)
    ('21000000-0000-0000-0003-000000000001', '20000000-0000-0000-0000-000000000003', 'الدقي', 'Dokki', 'dokki', 30.038200, 31.211900, false, 1),
    ('21000000-0000-0000-0003-000000000002', '20000000-0000-0000-0000-000000000003', 'المهندسين', 'Mohandessin', 'mohandessin', 30.056100, 31.201400, false, 2),
    ('21000000-0000-0000-0003-000000000003', '20000000-0000-0000-0000-000000000003', 'الشيخ زايد', 'Sheikh Zayed', 'sheikh-zayed', 30.029400, 30.972200, false, 3),
    ('21000000-0000-0000-0003-000000000004', '20000000-0000-0000-0000-000000000003', '6 أكتوبر', '6th of October', '6th-of-october', 29.961100, 30.929200, false, 4),
    -- Qalyubia (04)
    ('21000000-0000-0000-0004-000000000001', '20000000-0000-0000-0000-000000000004', 'بنها', 'Banha', 'banha', 30.466000, 31.184800, false, 1),
    ('21000000-0000-0000-0004-000000000002', '20000000-0000-0000-0000-000000000004', 'شبرا الخيمة', 'Shubra El Kheima', 'shubra-el-kheima', 30.128600, 31.242200, false, 2),
    -- Dakahlia (05)
    ('21000000-0000-0000-0005-000000000001', '20000000-0000-0000-0000-000000000005', 'المنصورة', 'Mansoura', 'mansoura', 31.040900, 31.378500, false, 1),
    ('21000000-0000-0000-0005-000000000002', '20000000-0000-0000-0000-000000000005', 'طلخا', 'Talkha', 'talkha', 31.053900, 31.377800, false, 2),
    -- Sharqia (06)
    ('21000000-0000-0000-0006-000000000001', '20000000-0000-0000-0000-000000000006', 'الزقازيق', 'Zagazig', 'zagazig', 30.587700, 31.502000, false, 1),
    ('21000000-0000-0000-0006-000000000002', '20000000-0000-0000-0000-000000000006', 'العاشر من رمضان', '10th of Ramadan', '10th-of-ramadan', 30.296700, 31.741700, false, 2),
    -- Gharbia (07)
    ('21000000-0000-0000-0007-000000000001', '20000000-0000-0000-0000-000000000007', 'طنطا', 'Tanta', 'tanta', 30.786500, 31.000400, false, 1),
    ('21000000-0000-0000-0007-000000000002', '20000000-0000-0000-0000-000000000007', 'المحلة الكبرى', 'El Mahalla El Kubra', 'el-mahalla-el-kubra', 30.970600, 31.166900, false, 2),
    -- Beheira (08)
    ('21000000-0000-0000-0008-000000000001', '20000000-0000-0000-0000-000000000008', 'دمنهور', 'Damanhur', 'damanhur', 31.034100, 30.468200, false, 1),
    ('21000000-0000-0000-0008-000000000002', '20000000-0000-0000-0000-000000000008', 'كفر الدوار', 'Kafr El Dawwar', 'kafr-el-dawwar', 31.133800, 30.129700, false, 2),
    -- Monufia (09)
    ('21000000-0000-0000-0009-000000000001', '20000000-0000-0000-0000-000000000009', 'شبين الكوم', 'Shibin El Kom', 'shibin-el-kom', 30.558600, 31.011900, false, 1),
    ('21000000-0000-0000-0009-000000000002', '20000000-0000-0000-0000-000000000009', 'مدينة السادات', 'Sadat City', 'sadat-city', 30.381100, 30.526900, false, 2),
    -- Kafr El Sheikh (10)
    ('21000000-0000-0000-0010-000000000001', '20000000-0000-0000-0000-000000000010', 'كفر الشيخ', 'Kafr El Sheikh', 'kafr-el-sheikh-city', 31.110700, 30.938800, false, 1),
    ('21000000-0000-0000-0010-000000000002', '20000000-0000-0000-0000-000000000010', 'دسوق', 'Desouk', 'desouk', 31.130600, 30.647800, false, 2),
    -- Damietta (11)
    ('21000000-0000-0000-0011-000000000001', '20000000-0000-0000-0000-000000000011', 'دمياط', 'Damietta', 'damietta-city', 31.417500, 31.814400, false, 1),
    ('21000000-0000-0000-0011-000000000002', '20000000-0000-0000-0000-000000000011', 'دمياط الجديدة', 'New Damietta', 'new-damietta', 31.437500, 31.674400, false, 2),
    -- Port Said (12)
    ('21000000-0000-0000-0012-000000000001', '20000000-0000-0000-0000-000000000012', 'حي الشرق', 'El Sharq', 'el-sharq', 31.265300, 32.301900, false, 1),
    ('21000000-0000-0000-0012-000000000002', '20000000-0000-0000-0000-000000000012', 'بورفؤاد', 'Port Fouad', 'port-fouad', 31.245800, 32.317500, false, 2),
    -- Ismailia (13)
    ('21000000-0000-0000-0013-000000000001', '20000000-0000-0000-0000-000000000013', 'الإسماعيلية', 'Ismailia', 'ismailia-city', 30.596500, 32.271500, false, 1),
    -- Suez (14)
    ('21000000-0000-0000-0014-000000000001', '20000000-0000-0000-0000-000000000014', 'السويس', 'Suez', 'suez-city', 29.966800, 32.549800, false, 1),
    -- Faiyum (15)
    ('21000000-0000-0000-0015-000000000001', '20000000-0000-0000-0000-000000000015', 'الفيوم', 'Faiyum', 'faiyum-city', 29.308400, 30.842800, false, 1),
    -- Beni Suef (16)
    ('21000000-0000-0000-0016-000000000001', '20000000-0000-0000-0000-000000000016', 'بني سويف', 'Beni Suef', 'beni-suef-city', 29.066100, 31.099400, false, 1),
    -- Minya (17)
    ('21000000-0000-0000-0017-000000000001', '20000000-0000-0000-0000-000000000017', 'المنيا', 'Minya', 'minya-city', 28.087100, 30.761800, false, 1),
    -- Asyut (18)
    ('21000000-0000-0000-0018-000000000001', '20000000-0000-0000-0000-000000000018', 'أسيوط', 'Asyut', 'asyut-city', 27.178300, 31.185900, false, 1),
    -- Sohag (19)
    ('21000000-0000-0000-0019-000000000001', '20000000-0000-0000-0000-000000000019', 'سوهاج', 'Sohag', 'sohag-city', 26.559100, 31.695700, false, 1),
    -- Qena (20)
    ('21000000-0000-0000-0020-000000000001', '20000000-0000-0000-0000-000000000020', 'قنا', 'Qena', 'qena-city', 26.155100, 32.716000, false, 1),
    -- Luxor (21)
    ('21000000-0000-0000-0021-000000000001', '20000000-0000-0000-0000-000000000021', 'الأقصر', 'Luxor', 'luxor-city', 25.687200, 32.639600, false, 1),
    -- Aswan (22)
    ('21000000-0000-0000-0022-000000000001', '20000000-0000-0000-0000-000000000022', 'أسوان', 'Aswan', 'aswan-city', 24.088900, 32.899800, false, 1),
    -- Red Sea (23)
    ('21000000-0000-0000-0023-000000000001', '20000000-0000-0000-0000-000000000023', 'الغردقة', 'Hurghada', 'hurghada', 27.257900, 33.811600, false, 1),
    -- New Valley (24)
    ('21000000-0000-0000-0024-000000000001', '20000000-0000-0000-0000-000000000024', 'الخارجة', 'Kharga', 'kharga', 25.439000, 30.558600, false, 1),
    -- Matrouh (25)
    ('21000000-0000-0000-0025-000000000001', '20000000-0000-0000-0000-000000000025', 'مرسى مطروح', 'Marsa Matrouh', 'marsa-matrouh', 31.354300, 27.237300, false, 1),
    -- North Sinai (26)
    ('21000000-0000-0000-0026-000000000001', '20000000-0000-0000-0000-000000000026', 'العريش', 'Arish', 'arish', 31.132100, 33.803300, false, 1),
    -- South Sinai (27)
    ('21000000-0000-0000-0027-000000000001', '20000000-0000-0000-0000-000000000027', 'شرم الشيخ', 'Sharm El Sheikh', 'sharm-el-sheikh', 27.915800, 34.329900, false, 1)
ON CONFLICT (id) DO NOTHING;
