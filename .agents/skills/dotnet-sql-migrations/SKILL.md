---
name: dotnet-sql-migrations
description: Author PostgreSQL / Neon Postgres baseline and incremental SQL migrations in db/ for Jadded DatabaseMigrator.
---

# SQL Migrations & Neon Postgres (`db/`)

1. **Baseline (`db/baseline/baseline.sql` & `seed.sql`)**:
   - Used for fresh databases only: skipped when `public.schema_migrations` already holds the `baseline:0000` marker or `public.users` exists.
   - Use `ON CONFLICT DO NOTHING` in `seed.sql` so seeding is idempotent.
2. **Incremental Migrations (`db/migrations/0001_<description>.sql`)**:
   - Never edit an already-applied migration file (`DatabaseMigrator` tracks SHA-256 checksums in `public.schema_migrations`).
   - Use `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, and `ADD COLUMN IF NOT EXISTS` where appropriate.
3. **Neon Postgres**:
   - Pooled connections (`DATABASE_URL`) are used by `NpgsqlDataSource` at runtime.
   - Direct connections (`DIRECT_DATABASE_URL` / `ConnectionStrings:DirectDatabase`) are used by `DatabaseMigrator` for advisory locks (`pg_try_advisory_lock`) and DDL.
