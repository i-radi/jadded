-- Incremental migration 0006: Home goods category hierarchy (6 parents, 37 subcategories),
-- dynamic attribute schemas, and listing price governance rules (STORY-011).

CREATE TABLE IF NOT EXISTS public.categories (
    id                         uuid PRIMARY KEY,
    parent_id                  uuid NULL REFERENCES public.categories(id),
    name_ar                    varchar(120) NOT NULL,
    name_en                    varchar(120) NOT NULL,
    slug                       varchar(120) NOT NULL,
    icon                       varchar(64) NULL,
    attribute_schema_json      jsonb NOT NULL DEFAULT '{"fields":[]}'::jsonb,
    min_allowed_price_egp      numeric(12,2) NOT NULL DEFAULT 0
                               CONSTRAINT categories_min_price_check CHECK (min_allowed_price_egp >= 0),
    auto_approve_max_price_egp numeric(12,2) NOT NULL DEFAULT 0
                               CONSTRAINT categories_auto_approve_price_check CHECK (auto_approve_max_price_egp = 0 OR auto_approve_max_price_egp >= min_allowed_price_egp),
    force_admin_review         boolean NOT NULL DEFAULT false,
    is_active                  boolean NOT NULL DEFAULT true,
    display_order              integer NOT NULL DEFAULT 100,
    created_at                 timestamptz NOT NULL DEFAULT now(),
    created_by                 uuid NULL,
    updated_at                 timestamptz NOT NULL DEFAULT now(),
    updated_by                 uuid NULL,
    is_deleted                 boolean NOT NULL DEFAULT false,
    deleted_at                 timestamptz NULL,
    deleted_by                 uuid NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_categories_slug_active
    ON public.categories (lower(slug))
    WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS ix_categories_parent_order
    ON public.categories (parent_id, display_order)
    WHERE is_deleted = false;

-- 6 Parent Categories
INSERT INTO public.categories (id, parent_id, name_ar, name_en, slug, icon, attribute_schema_json, min_allowed_price_egp, auto_approve_max_price_egp, force_admin_review, is_active, display_order)
VALUES
    ('30000000-0000-0000-0000-000000000001', NULL, 'أجهزة كهربائية كبيرة', 'Large Appliances', 'large-appliances', 'refrigerator', '{"fields":[]}'::jsonb, 0, 0, false, true, 1),
    ('30000000-0000-0000-0000-000000000002', NULL, 'أجهزة كهربائية صغيرة', 'Small Appliances', 'small-appliances', 'blender', '{"fields":[]}'::jsonb, 0, 0, false, true, 2),
    ('30000000-0000-0000-0000-000000000003', NULL, 'أثاث وعفش', 'Furniture', 'furniture', 'sofa', '{"fields":[]}'::jsonb, 0, 0, false, true, 3),
    ('30000000-0000-0000-0000-000000000004', NULL, 'سجاد ومفروشات', 'Carpets & Furnishings', 'carpets-furnishings', 'rug', '{"fields":[]}'::jsonb, 0, 0, false, true, 4),
    ('30000000-0000-0000-0000-000000000005', NULL, 'مطبخ وأدوات منزلية', 'Kitchen & Homeware', 'kitchen-homeware', 'utensils', '{"fields":[]}'::jsonb, 0, 0, false, true, 5),
    ('30000000-0000-0000-0000-000000000006', NULL, 'ديكور وإضاءة ومنوعات', 'Decor & Lighting', 'decor-lighting', 'lamp', '{"fields":[]}'::jsonb, 0, 0, false, true, 6)
ON CONFLICT (id) DO NOTHING;

-- 37 Subcategories
INSERT INTO public.categories (id, parent_id, name_ar, name_en, slug, icon, attribute_schema_json, min_allowed_price_egp, auto_approve_max_price_egp, force_admin_review, is_active, display_order)
VALUES
    -- 1. Large Appliances (9)
    ('31000000-0000-0000-0001-000000000001', '30000000-0000-0000-0000-000000000001', 'ثلاجات', 'Refrigerators', 'refrigerators', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":true},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false},{"key":"capacity","labelAr":"السعة / القدم","labelEn":"Capacity / Cu.ft","type":"text","required":false}]}'::jsonb,
     1500, 3000, false, true, 1),
    ('31000000-0000-0000-0001-000000000002', '30000000-0000-0000-0000-000000000001', 'ديب فريزر', 'Deep Freezers', 'deep-freezers', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":true},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false},{"key":"capacity","labelAr":"السعة / الأدراج","labelEn":"Capacity / Drawers","type":"text","required":false}]}'::jsonb,
     1500, 3000, false, true, 2),
    ('31000000-0000-0000-0001-000000000003', '30000000-0000-0000-0000-000000000001', 'غسالات ملابس', 'Washing Machines', 'washing-machines', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":true},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false},{"key":"capacity","labelAr":"السعة (كيلو)","labelEn":"Capacity (kg)","type":"text","required":false}]}'::jsonb,
     1500, 3000, false, true, 3),
    ('31000000-0000-0000-0001-000000000004', '30000000-0000-0000-0000-000000000001', 'غسالات أطباق', 'Dishwashers', 'dishwashers', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":true},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false},{"key":"capacity","labelAr":"عدد الأفراد","labelEn":"Place Settings","type":"text","required":false}]}'::jsonb,
     1500, 3000, false, true, 4),
    ('31000000-0000-0000-0001-000000000005', '30000000-0000-0000-0000-000000000001', 'بوتاجازات', 'Gas Cookers & Stoves', 'cookers-stoves', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":true},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false},{"key":"capacity","labelAr":"عدد الشعلات / المقاس","labelEn":"Burners / Size","type":"text","required":false}]}'::jsonb,
     1500, 3000, false, true, 5),
    ('31000000-0000-0000-0001-000000000006', '30000000-0000-0000-0000-000000000001', 'أفران بلت إن', 'Built-in Ovens', 'built-in-ovens', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":true},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false},{"key":"capacity","labelAr":"المقاس / السعة","labelEn":"Size / Capacity","type":"text","required":false}]}'::jsonb,
     1500, 3000, false, true, 6),
    ('31000000-0000-0000-0001-000000000007', '30000000-0000-0000-0000-000000000001', 'تكييفات', 'Air Conditioners', 'air-conditioners', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":true},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false},{"key":"hp","labelAr":"القدرة (حصان)","labelEn":"Horsepower (HP)","type":"text","required":false},{"key":"coolHeat","labelAr":"بارد / ساخن","labelEn":"Cool / Heat","type":"boolean","required":false}]}'::jsonb,
     1500, 3000, false, true, 7),
    ('31000000-0000-0000-0001-000000000008', '30000000-0000-0000-0000-000000000001', 'سخانات غاز/كهرباء', 'Water Heaters', 'water-heaters', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":true},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false},{"key":"capacity","labelAr":"السعة (لتر)","labelEn":"Capacity (Liters)","type":"text","required":false}]}'::jsonb,
     800, 3000, false, true, 8),
    ('31000000-0000-0000-0001-000000000009', '30000000-0000-0000-0000-000000000001', 'شاشات وتلفزيونات', 'TVs & Screens', 'tvs-screens', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":true},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false},{"key":"inches","labelAr":"المقاس (بوصة)","labelEn":"Screen Size (Inches)","type":"number","required":false}]}'::jsonb,
     800, 3000, false, true, 9),

    -- 2. Small Appliances (8)
    ('31000000-0000-0000-0002-000000000001', '30000000-0000-0000-0000-000000000002', 'ميكروويف', 'Microwaves', 'microwaves', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":false},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false}]}'::jsonb,
     150, 1500, false, true, 1),
    ('31000000-0000-0000-0002-000000000002', '30000000-0000-0000-0000-000000000002', 'مكانس', 'Vacuum Cleaners', 'vacuum-cleaners', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":false},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false}]}'::jsonb,
     150, 1500, false, true, 2),
    ('31000000-0000-0000-0002-000000000003', '30000000-0000-0000-0000-000000000002', 'مراوح', 'Fans', 'fans', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":false},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false}]}'::jsonb,
     150, 1500, false, true, 3),
    ('31000000-0000-0000-0002-000000000004', '30000000-0000-0000-0000-000000000002', 'دفايات', 'Heaters', 'heaters', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":false},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false}]}'::jsonb,
     150, 1500, false, true, 4),
    ('31000000-0000-0000-0002-000000000005', '30000000-0000-0000-0000-000000000002', 'خلاطات وكبّة', 'Blenders & Food Processors', 'blenders-processors', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":false},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false}]}'::jsonb,
     150, 1500, false, true, 5),
    ('31000000-0000-0000-0002-000000000006', '30000000-0000-0000-0000-000000000002', 'كاتل وماكينات قهوة', 'Kettles & Coffee Makers', 'kettles-coffee-makers', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":false},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false}]}'::jsonb,
     150, 1500, false, true, 6),
    ('31000000-0000-0000-0002-000000000007', '30000000-0000-0000-0000-000000000002', 'مكواة', 'Irons', 'irons', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":false},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false}]}'::jsonb,
     150, 1500, false, true, 7),
    ('31000000-0000-0000-0002-000000000008', '30000000-0000-0000-0000-000000000002', 'إير فراير', 'Air Fryers', 'air-fryers', NULL,
     '{"fields":[{"key":"brand","labelAr":"الماركة","labelEn":"Brand","type":"text","required":false},{"key":"approxAgeYears","labelAr":"العمر التقريبي (سنوات)","labelEn":"Approximate Age (Years)","type":"number","required":false},{"key":"repairedBefore","labelAr":"تمت صيانته من قبل؟","labelEn":"Repaired Before?","type":"boolean","required":false}]}'::jsonb,
     150, 1500, false, true, 8),

    -- 3. Furniture (8)
    ('31000000-0000-0000-0003-000000000001', '30000000-0000-0000-0000-000000000003', 'غرف نوم', 'Bedrooms', 'bedrooms', NULL,
     '{"fields":[{"key":"material","labelAr":"الخامة","labelEn":"Material","type":"text","required":false},{"key":"approxDimensions","labelAr":"الأبعاد التقريبية","labelEn":"Approximate Dimensions","type":"text","required":false},{"key":"pieceCount","labelAr":"عدد القطع","labelEn":"Piece Count","type":"number","required":false}]}'::jsonb,
     1000, 2500, false, true, 1),
    ('31000000-0000-0000-0003-000000000002', '30000000-0000-0000-0000-000000000003', 'سراير ومراتب', 'Beds & Mattresses', 'beds-mattresses', NULL,
     '{"fields":[{"key":"material","labelAr":"الخامة","labelEn":"Material","type":"text","required":false},{"key":"approxDimensions","labelAr":"الأبعاد التقريبية","labelEn":"Approximate Dimensions","type":"text","required":false},{"key":"pieceCount","labelAr":"عدد القطع","labelEn":"Piece Count","type":"number","required":false}]}'::jsonb,
     1000, 2500, false, true, 2),
    ('31000000-0000-0000-0003-000000000003', '30000000-0000-0000-0000-000000000003', 'دواليب', 'Wardrobes', 'wardrobes', NULL,
     '{"fields":[{"key":"material","labelAr":"الخامة","labelEn":"Material","type":"text","required":false},{"key":"approxDimensions","labelAr":"الأبعاد التقريبية","labelEn":"Approximate Dimensions","type":"text","required":false},{"key":"pieceCount","labelAr":"عدد القطع / الضلف","labelEn":"Piece / Door Count","type":"number","required":false}]}'::jsonb,
     1000, 2500, false, true, 3),
    ('31000000-0000-0000-0003-000000000004', '30000000-0000-0000-0000-000000000003', 'أنتريهات وركن وكنب', 'Sofas & Living Room Sets', 'sofas-living-sets', NULL,
     '{"fields":[{"key":"material","labelAr":"الخامة","labelEn":"Material","type":"text","required":false},{"key":"approxDimensions","labelAr":"الأبعاد التقريبية","labelEn":"Approximate Dimensions","type":"text","required":false},{"key":"pieceCount","labelAr":"عدد القطع","labelEn":"Piece Count","type":"number","required":false}]}'::jsonb,
     1000, 2500, false, true, 4),
    ('31000000-0000-0000-0003-000000000005', '30000000-0000-0000-0000-000000000003', 'سفرة وكراسي', 'Dining Tables & Chairs', 'dining-tables-chairs', NULL,
     '{"fields":[{"key":"material","labelAr":"الخامة","labelEn":"Material","type":"text","required":false},{"key":"approxDimensions","labelAr":"الأبعاد التقريبية","labelEn":"Approximate Dimensions","type":"text","required":false},{"key":"pieceCount","labelAr":"عدد القطع / الكراسي","labelEn":"Piece / Chair Count","type":"number","required":false}]}'::jsonb,
     250, 2500, false, true, 5),
    ('31000000-0000-0000-0003-000000000006', '30000000-0000-0000-0000-000000000003', 'ترابيزات ومكاتب', 'Tables & Desks', 'tables-desks', NULL,
     '{"fields":[{"key":"material","labelAr":"الخامة","labelEn":"Material","type":"text","required":false},{"key":"approxDimensions","labelAr":"الأبعاد التقريبية","labelEn":"Approximate Dimensions","type":"text","required":false},{"key":"pieceCount","labelAr":"عدد القطع","labelEn":"Piece Count","type":"number","required":false}]}'::jsonb,
     250, 2500, false, true, 6),
    ('31000000-0000-0000-0003-000000000007', '30000000-0000-0000-0000-000000000003', 'نيش ومكتبات', 'Display Cabinets & Bookcases', 'cabinets-bookcases', NULL,
     '{"fields":[{"key":"material","labelAr":"الخامة","labelEn":"Material","type":"text","required":false},{"key":"approxDimensions","labelAr":"الأبعاد التقريبية","labelEn":"Approximate Dimensions","type":"text","required":false},{"key":"pieceCount","labelAr":"عدد القطع","labelEn":"Piece Count","type":"number","required":false}]}'::jsonb,
     1000, 2500, false, true, 7),
    ('31000000-0000-0000-0003-000000000008', '30000000-0000-0000-0000-000000000003', 'جزامات', 'Shoe Racks', 'shoe-racks', NULL,
     '{"fields":[{"key":"material","labelAr":"الخامة","labelEn":"Material","type":"text","required":false},{"key":"approxDimensions","labelAr":"الأبعاد التقريبية","labelEn":"Approximate Dimensions","type":"text","required":false},{"key":"pieceCount","labelAr":"عدد القطع","labelEn":"Piece Count","type":"number","required":false}]}'::jsonb,
     250, 2500, false, true, 8),

    -- 4. Carpets & Furnishings (4)
    ('31000000-0000-0000-0004-000000000001', '30000000-0000-0000-0000-000000000004', 'سجاد وموكيت', 'Carpets & Rugs', 'carpets-rugs', NULL,
     '{"fields":[{"key":"approxSize","labelAr":"المقاس التقريبي","labelEn":"Approximate Size","type":"text","required":true}]}'::jsonb,
     150, 1500, false, true, 1),
    ('31000000-0000-0000-0004-000000000002', '30000000-0000-0000-0000-000000000004', 'مشايات', 'Runners', 'runners', NULL,
     '{"fields":[{"key":"approxSize","labelAr":"المقاس التقريبي","labelEn":"Approximate Size","type":"text","required":false}]}'::jsonb,
     150, 1500, false, true, 2),
    ('31000000-0000-0000-0004-000000000003', '30000000-0000-0000-0000-000000000004', 'ستاير وبراقع', 'Curtains & Drapes', 'curtains-drapes', NULL,
     '{"fields":[{"key":"approxSize","labelAr":"المقاس التقريبي","labelEn":"Approximate Size","type":"text","required":false}]}'::jsonb,
     150, 1500, false, true, 3),
    ('31000000-0000-0000-0004-000000000004', '30000000-0000-0000-0000-000000000004', 'بطاطين وألحفة', 'Blankets & Quilts', 'blankets-quilts', NULL,
     '{"fields":[{"key":"approxSize","labelAr":"المقاس التقريبي","labelEn":"Approximate Size","type":"text","required":false}]}'::jsonb,
     150, 1500, false, true, 4),

    -- 5. Kitchen & Homeware (4)
    ('31000000-0000-0000-0005-000000000001', '30000000-0000-0000-0000-000000000005', 'أطقم حلل', 'Cookware Sets', 'cookware-sets', NULL,
     '{"fields":[{"key":"brandOrMaterial","labelAr":"الماركة أو الخامة","labelEn":"Brand or Material","type":"text","required":false},{"key":"pieceCount","labelAr":"عدد القطع","labelEn":"Piece Count","type":"number","required":false}]}'::jsonb,
     150, 1500, false, true, 1),
    ('31000000-0000-0000-0005-000000000002', '30000000-0000-0000-0000-000000000005', 'أطقم سفرة وصيني', 'Dinnerware & Porcelain', 'dinnerware-porcelain', NULL,
     '{"fields":[{"key":"brandOrMaterial","labelAr":"الماركة أو الخامة","labelEn":"Brand or Material","type":"text","required":false},{"key":"pieceCount","labelAr":"عدد القطع","labelEn":"Piece Count","type":"number","required":false}]}'::jsonb,
     150, 1500, false, true, 2),
    ('31000000-0000-0000-0005-000000000003', '30000000-0000-0000-0000-000000000005', 'فلاتر مياه', 'Water Filters', 'water-filters', NULL,
     '{"fields":[{"key":"brandOrMaterial","labelAr":"الماركة أو الخامة","labelEn":"Brand or Material","type":"text","required":false},{"key":"pieceCount","labelAr":"عدد المراحل","labelEn":"Stages","type":"number","required":false}]}'::jsonb,
     150, 1500, false, true, 3),
    ('31000000-0000-0000-0005-000000000004', '30000000-0000-0000-0000-000000000005', 'كولدير/مبرد مياه', 'Water Dispensers', 'water-dispensers', NULL,
     '{"fields":[{"key":"brandOrMaterial","labelAr":"الماركة أو الخامة","labelEn":"Brand or Material","type":"text","required":false},{"key":"pieceCount","labelAr":"عدد الحنفيات","labelEn":"Taps","type":"number","required":false}]}'::jsonb,
     150, 1500, false, true, 4),

    -- 6. Decor & Lighting (4)
    ('31000000-0000-0000-0006-000000000001', '30000000-0000-0000-0000-000000000006', 'نجف وأباجورات', 'Chandeliers & Lamps', 'chandeliers-lamps', NULL,
     '{"fields":[{"key":"type","labelAr":"النوع","labelEn":"Type","type":"text","required":false},{"key":"approxDimensions","labelAr":"الأبعاد التقريبية","labelEn":"Approximate Dimensions","type":"text","required":false}]}'::jsonb,
     100, 1000, false, true, 1),
    ('31000000-0000-0000-0006-000000000002', '30000000-0000-0000-0000-000000000006', 'مرايات', 'Mirrors', 'mirrors', NULL,
     '{"fields":[{"key":"type","labelAr":"النوع","labelEn":"Type","type":"text","required":false},{"key":"approxDimensions","labelAr":"الأبعاد التقريبية","labelEn":"Approximate Dimensions","type":"text","required":false}]}'::jsonb,
     100, 1000, false, true, 2),
    ('31000000-0000-0000-0006-000000000003', '30000000-0000-0000-0000-000000000006', 'ساعات وبراويز', 'Clocks & Frames', 'clocks-frames', NULL,
     '{"fields":[{"key":"type","labelAr":"النوع","labelEn":"Type","type":"text","required":false},{"key":"approxDimensions","labelAr":"الأبعاد التقريبية","labelEn":"Approximate Dimensions","type":"text","required":false}]}'::jsonb,
     100, 1000, false, true, 3),
    ('31000000-0000-0000-0006-000000000004', '30000000-0000-0000-0000-000000000006', 'مستلزمات بلكونة وحمام', 'Balcony & Bath Accessories', 'balcony-bath-accessories', NULL,
     '{"fields":[{"key":"type","labelAr":"النوع","labelEn":"Type","type":"text","required":false},{"key":"approxDimensions","labelAr":"الأبعاد التقريبية","labelEn":"Approximate Dimensions","type":"text","required":false}]}'::jsonb,
     100, 1000, false, true, 4)
ON CONFLICT (id) DO NOTHING;
