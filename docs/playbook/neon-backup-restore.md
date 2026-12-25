# Neon backup and restore (STORY-062)

## Retention (check before relying on it)
From [Neon's history window page](https://neon.com/docs/postgres/backup-restore/history-window), read in December 2026:

| Plan | Default | Maximum |
|---|---|---|
| Free | 6 hours | 6 hours (up to 1 GB of history) |
| Launch | 1 day | 7 days |
| Scale | 1 day | 30 days |

Set it in the console: Project settings, Postgres, History window. **On the Free plan a mistake noticed more than 6 hours later cannot be undone from history.**

## Restore to a point in time (rehearsal and real incident)
1. Note the time (with time zone) just before the damage.
2. In the Neon console create a new branch from the production branch at that time. Do not restore production in place as the first step.
3. Check the new branch:
   - `select count(*) from public.users;`, the same for `listings`, `listing_photos`, `user_subscriptions`, `audit_log`
   - `select id, title, created_at from public.listings order by created_at desc limit 5;`
   - `select name, applied_at from public.schema_migrations order by name desc limit 5;`
4. Start the API locally against the branch (`ConnectionStrings__Database`, `Jobs__Enabled=false`, no e-mail or push credentials) and open `/health/ready` and a few listings. The API applies pending migrations on start, so use a throwaway branch for this.
5. Point production at it: add new versions of the `DATABASE_URL` and `DIRECT_DATABASE_URL` secrets in Secret Manager with the branch's connection strings, then redeploy the API (or `gcloud run services update jadded-api` with `--update-secrets`). Data written after the restore point is lost unless copied over from the old branch.
6. To go back, add the previous connection strings as new secret versions and redeploy. Keep the old branch until you are sure.

The console's "Restore from history" on the production branch overwrites it in place (Neon keeps a `..._old_...` backup branch); use it only when steps 2 to 4 have shown the point is right.

## Optional weekly dump outside Neon
`pg_dump --format=custom --no-owner "$DIRECT_DATABASE_URL" > jadded-YYYY-MM-DD.dump`, restored with `pg_restore --no-owner -d <target>`. The file contains personal data: encrypt it, limit who can read it, and delete old copies on a schedule that matches the privacy policy.

## Not covered
Uploaded files (R2) are not part of a database restore. A restored database can point at files that were deleted afterwards, and newer files have no rows.

## Rehearsal log
STORY-062 AC5 stays open until the owner records one rehearsal.

| Date | Who | Restore point | Duration | Result |
|---|---|---|---|---|
| | | | | |
