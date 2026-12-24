-- Incremental migration 0013: Remove the boilerplate sample catalog (STORY-050).
-- public.products and public.items came from the starter template and are not part of Jadded;
-- the baseline no longer creates them, so this converges existing databases with fresh ones.
-- Dropping a table also drops its indexes (ux_products_sku_active, ux_items_code_active) and
-- CHECK constraints. Neither table is referenced by a foreign key, so no CASCADE is needed.

DROP TABLE IF EXISTS public.products;
DROP TABLE IF EXISTS public.items;

-- Starter-template flag that no code reads. Only the untouched seeded value is removed.
DELETE FROM public.app_settings
WHERE key = 'featureFlags'
  AND value_json = '{"newTableView": true}'::jsonb;
