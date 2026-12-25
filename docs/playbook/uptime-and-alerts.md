# Uptime checks, alerts and error reporting (STORY-062)

## What the deploy does
`production-cd.yml` (step "Configure uptime checks and alerts", after the Web deploy) creates or updates four Google Cloud Monitoring uptime checks and one e-mail alert per check. It only warns when something is missing; a deploy never fails because of monitoring.

| Check | URL | Every | Alerts after about |
|---|---|---|---|
| `jadded-api-live` | API `/health/live` (no database) | 1 min | 3 to 5 min |
| `jadded-web-home` | Web `/` | 1 min | 3 to 5 min |
| `jadded-api-ready` | API `/health/ready` (database) | 5 min | 7 min |
| `jadded-api-jobs` | API `/health/jobs`, body contains `Healthy` | 5 min | 7 min |

**A database-only outage may take up to about 7 minutes to alert.** The database checks run less often so Neon can suspend; if the Free plan's compute hours still run out, raise `UPTIME_READY_PERIOD_MINUTES` to 10 or 15. The home page is rendered on the server, so if it reads from the API the 1-minute web check also wakes the database; watch Neon's compute usage after the first week. A degraded (not failing) job answers 200 with `Degraded`, which fails the content match.

## Owner setup (once)
1. Enable `monitoring.googleapis.com` and grant the deploy service account `roles/monitoring.editor`.
2. Set the repository variable `ALERT_EMAIL`. Optional: `UPTIME_READY_PERIOD_MINUTES` (1, 5, 10 or 15; default 5).
3. Deploy, then confirm delivery: temporarily point one check at a path that answers 404 (`gcloud monitoring uptime update CHECK_ID --path=/nope`), wait for the e-mail, and set the path back.

## Manual commands
```bash
PROJECT=your-project; API_HOST=jadded-api-xxxx.run.app

gcloud monitoring uptime create jadded-api-live --project=$PROJECT \
  --resource-type=uptime-url --resource-labels=host=$API_HOST,project_id=$PROJECT \
  --protocol=https --path=/health/live --validate-ssl --period=1 --timeout=10

# jadded-api-ready: --path=/health/ready --period=5
# jadded-api-jobs:  --path=/health/jobs --period=5 --matcher-content=Healthy --matcher-type=contains-string
# jadded-web-home:  --resource-labels=host=<web host>,project_id=$PROJECT --path=/ --period=1

gcloud beta monitoring channels create --project=$PROJECT --display-name="Jadded alerts" \
  --type=email --channel-labels=email_address=you@example.com

gcloud monitoring uptime list-configs --project=$PROJECT
gcloud monitoring policies create --project=$PROJECT --policy-from-file=policy.json
```
For `policy.json`, use the block in the workflow step: condition `uptime_check/check_passed` for the check id, more than one region failing, with the channel's resource name in `notificationChannels`.

## Error reporting (Sentry)
Off until a DSN is set; errors only (no tracing, replay or profiling).

| Where | GitHub setting | Becomes |
|---|---|---|
| API | variable `SENTRY_DSN_API` | `Sentry__Dsn` (release = commit SHA, environment = `Deployment__Environment`) |
| Web, browser | variable `NEXT_PUBLIC_SENTRY_DSN` (read at build) | same name; `NEXT_PUBLIC_SENTRY_RELEASE` = commit SHA |
| Web, server | variable `SENTRY_DSN_WEB`, else `NEXT_PUBLIC_SENTRY_DSN` | `SENTRY_DSN` at run time |
| Source maps | variables `SENTRY_ORG`, `SENTRY_PROJECT`; secret `SENTRY_AUTH_TOKEN` | build only |

Request bodies, cookies, query strings, secret headers, e-mail addresses, phone numbers, tokens and codes are removed before an event leaves the API; only the user id is kept. After setup, force one error per app and check the release, environment and scrubbed data in Sentry.

## Smoke test
`Smoke test (on demand)` in GitHub Actions; run it after the first deploy. Set, in the chosen GitHub environment: secrets `SMOKE_ADMIN_EMAIL`, `SMOKE_ADMIN_PASSWORD`, and either `SMOKE_DATABASE_URL` with variable `SMOKE_EMAIL_DOMAIN` (full mode, never production) or secrets `SMOKE_SELLER_EMAIL`, `SMOKE_SELLER_PASSWORD` (account mode). Variables: `SMOKE_API_URL` (or the `api_url` input), `PRODUCTION_API_URL`. Production hosts (`jadded.eg`, `PRODUCTION_API_URL`, `SITE_URL`, and any `*.run.app` while `PRODUCTION_API_URL` is unset) need `allow_production`. The WhatsApp OTP flag must be off for full mode. No QA or Staging deployment exists yet, so full mode currently works only against a locally run API: `cd scripts/smoke && npm install && node smoke.mjs` with the same names as environment variables.
