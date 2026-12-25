-- Initial reference seed data for Jadded.
-- Intentionally empty: Jadded reference data (geo catalog, categories, subscription plans, app_settings)
-- is seeded by the incremental migrations in db/migrations. Keep any statement added here idempotent
-- (ON CONFLICT DO NOTHING).

-- No-op statement so the migrator never sends a comment-only command.
SELECT 1;
