-- Incremental migration 0009: Prioritize New Borg El Arab as the first Alexandria district option.
UPDATE public.districts
SET display_order = 0
WHERE id = '21000000-0000-0000-0001-000000000033'
   OR slug = 'new-borg-el-arab';
