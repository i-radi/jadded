# Sprint 9 — External Integrations & Credentials Briefing

- **Sprint:** Sprint 9 — Launch Readiness (`STORY-056`, `057`, `058`, `059`, `060`, `061`, `062`, `038`)
- **Prepared by:** `integrations-engineer` (Stage 7)
- **Target Audience:** `@i-radi`
- **Security Rule:** This document contains **zero real secrets**. Store all keys in GitHub Secrets/Variables, Google Cloud Secret Manager, Cloud Run, or Expo EAS Environment Variables.
- **Source note:** names below were checked against the code and the workflows on branch `feat/sprint-9-launch-readiness` at commit `f050593` (`STORY-038` included).
- **Provider steps** (Google, Apple, Cloudflare, Neon, Sentry, Expo) written here are from memory unless a repository document is cited: confirm against the provider's current documentation before relying on them.

---

## Executive Summary

In order of urgency:

1. **Before merging to `Production`:** set the `SITE_URL` variable, create the `BFF_CLIENT_IP_SECRET` secret, create the **private R2 bucket**, and ship API, Web and Mobile together (section 1).
2. **Before the production deploy:** rehearse migrations on a Neon branch and take a fresh backup branch. Migrations `0011` onwards have never run on real production-like data, and `0021` and `0022` **change existing data** (section 2).
3. **Right after the first deploy:** run the smoke test, set up alerts and Sentry, check how many phone numbers were cleared (sections 2, 3 and 4).
4. **Before the stores:** a **new EAS build**, app-link variables, minimum-version settings, reviewer accounts, Data safety and privacy labels (section 5).
5. **Before the stores and before announcing:** the legal pages are **drafts**. You must supply the legal details and have a lawyer review them (section 6).
6. **After the site is public:** Search Console and sitemap (section 7).
7. **Once running:** video limits, admin digest and dashboard (sections 8 to 10).

No new paid account is required. Sentry, uptime checks and storage are expected to fit free allowances at launch (confirm current limits).

---

## 1. Deploy Blockers (Needed before the merge)

### 1.1 What & Why
- **Story:** `STORY-056`, `058`, `038`.
- In Production the API **refuses to start** unless it has at least one CORS origin that is `https`, without a path, trailing slash or `*`.
- The Web server forwards the visitor's IP to the API, protected by a shared secret. Without it every web visitor looks like one address to the rate limits and the login throttle.
- Payment screenshots and videos go to a **private** bucket. Until it is configured the app starts, logs an error, and refuses those uploads with `503 PRIVATE_STORAGE_UNCONFIGURED`.
- Registration now requires the accepted terms version (`422 TERMS_ACCEPTANCE_REQUIRED`, or `409 TERMS_VERSION_OUTDATED`), so **API, Web and Mobile must ship together**. An older Web or app cannot register anyone.

### 1.2 How the workflow supplies the CORS origins
`production-cd.yml` builds them in this order:

1. If `CLOUDRUN_API_ENV_VARS` already contains `Cors__AllowedOrigins`, that wins and nothing else is added.
2. Otherwise `SITE_URL` becomes `Cors__AllowedOrigins__0`.
3. If `SITE_URL` is missing or not a plain https origin, the URL of the existing Cloud Run Web service is used.
4. If neither exists, the API deploy step **fails**. On a first-ever deploy there is no Web service yet, so `SITE_URL` is effectively required.
5. `CORS_EXTRA_ORIGINS` (optional, comma or space separated, for example a `www` address) is appended. An invalid value fails the step.

If you set `Cors__AllowedOrigins` by hand earlier, check that it is still right: it overrides the automatic value.

### 1.3 Names and where each goes
| Name | Where | Required | Notes |
| :--- | :--- | :--- | :--- |
| `SITE_URL` | GitHub **variable** | Yes | https origin without a path, for example `https://jadded.eg` |
| `CORS_EXTRA_ORIGINS` | GitHub variable | Optional | Further https origins |
| `BFF_CLIENT_IP_SECRET` | Google Secret Manager | Strongly recommended | 32+ characters, no newline. Reaches the API as `Bff__ClientIpSecret` and Web as `BFF_CLIENT_IP_SECRET`. **Both** Cloud Run runtime service accounts must be able to read it |
| `FileStorage__R2__PrivateBucket` | inside `CLOUDRUN_API_ENV_VARS` | Yes for proofs and video | A second bucket, **different** from `FileStorage__R2__Bucket`. The S3 name is `FileStorage__S3__PrivateBucket` |
| `MEDIA_PRIVATE_ORIGINS` | GitHub **variable**, passed to the Web service by `production-cd.yml` | For video | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `MEDIA_PUBLIC_ORIGINS` | GitHub variable | Optional | Public media host(s) for the Content-Security-Policy. The workflow also accepts `MEDIA_PUBLIC_ORIGIN`. Unset: any https image is allowed |

Without `MEDIA_PRIVATE_ORIGINS` the deploy only warns, and the browser policy allows video from any https origin.

### 1.4 How to obtain
Run in Git Bash, Linux, macOS or Cloud Shell, not PowerShell.

```bash
openssl rand -hex 32 | tr -d '\n' | gcloud secrets create BFF_CLIENT_IP_SECRET --data-file=- --project=<PROJECT_ID>
gcloud secrets add-iam-policy-binding BFF_CLIENT_IP_SECRET --project=<PROJECT_ID> \
  --member=serviceAccount:<RUNTIME_SERVICE_ACCOUNT> --role=roles/secretmanager.secretAccessor
```

Repeat the second command for the Web runtime account if it differs. The deploy service account must also be able to see the secret (the same role is enough); if it cannot, the workflow only warns "Client IP forwarding is off" and deploys without it.

Private bucket (confirm against Cloudflare's current documentation):
1. R2 → create a bucket, for example `jadded-private`. Do **not** enable public access, `r2.dev` or a custom domain on it.
2. Give the existing R2 API token **Object Read & Write** on both buckets (or create a new token and update `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`).
3. Add `FileStorage__R2__PrivateBucket=<name>` to `CLOUDRUN_API_ENV_VARS`.

Both deploy steps replace all environment variables of the service. A value typed by hand in the Cloud Run console is lost at the next deploy.

### 1.5 Smoke Test Checklist
- [ ] The API deploy succeeds; no "No CORS origin" error and no "Client IP forwarding is off" warning.
- [ ] The website loads, you can register a new account and sign in.
- [ ] API logs show your own IP on requests made through the website, not the Web server's.
- [ ] No "No private bucket is configured" error in the API log.
- [ ] A payment screenshot URL opened signed out answers `401`; as another user `403`.
- [ ] Browser console on the live site shows no Content-Security-Policy violations (also with Google sign-in and after accepting tracking).

### 1.6 Cost & Risk
- A second R2 bucket shares the account's free allowance (confirm current limits).
- Old payment screenshots are moved to the private bucket by the hourly job. Until it has run, they are still where they were.
- The API deploys first and Web waits for a second approval. In between, the old website cannot register users: approve the Web deploy promptly.
- Anyone who has the shared secret can fake a client IP. Rotate it by adding a secret version and redeploying both services.

---

## 2. Database Migrations (Needed before the production deploy)

### 2.1 What & Why
- The API applies pending migrations at startup, in order. A failing one stops the new revision.
- Migrations `0011`–`0027` have never been applied to a production-like PostgreSQL. **CI, and therefore the first real-PostgreSQL run of these migrations, happens when the pull request is opened. Pushing the feature branch does not run it** (`ci.yml` also runs on a push to `QA` or `Staging` and on manual start). The suite uses a `postgres:17` service and starts from an empty database, so it does not prove the result on your data.

### 2.2 Sprint 9 migrations
| File | What it does | Changes existing data? |
| :--- | :--- | :--- |
| `0021_security_hardening.sql` | Unique phone per account, login throttle table, file deletion queue, private proof links | **Yes.** Rewrites phone numbers to `+20…`; **clears duplicate numbers from all but one account**; clears campaign data of already deleted users and queues their files for deletion |
| `0022_user_blocks_and_mobile_version.sql` | User blocks table, minimum app version settings | **Yes.** Blanks the email kept in sign-up codes and social links of already deleted users |
| `0023_admin_kpis_audit.sql` | Contact-reveal table, first publish date, audit indexes, digest settings | Back-fills `first_published_at` from the approval date. Past reveals cannot be back-filled |
| `0024_terms_acceptance.sql` | Accepted terms version and time; widens `full_name` to 160 | No values change. Existing users are asked to accept at next use |
| `0025_seo_thumbnails.sql` | Thumbnail columns, old-slug redirects | Schema only; the **hourly job** then back-fills thumbnails, 50 photos per run |
| `0026_search_and_views.sql` | `pg_trgm`, normalised search text, view de-duplication tables | **Yes.** Back-fills the search text of every listing |
| `0027_listing_video.sql` | `categories.allows_video`, `listing_videos` table, settings `Listings.VideoMaxSeconds` and `Listings.VideoMaxMb` | Switches video on for powered-appliance categories, only when the column is first created |

For `0011`–`0020` see [Sprint 8](./sprint-8-integrations.md) section 2.

Who keeps a duplicated phone number: a banned account first, then a verified one, then the oldest. The others lose the number, keep their listings, and buyers cannot reveal their contact until they add a number again.

### 2.3 Rehearse on a Neon branch
Follow [Sprint 8](./sprint-8-integrations.md) section 2.2 (run the API locally with `ConnectionStrings__Database` and `ConnectionStrings__DirectDatabase` pointing at the branch; add `Jobs__Enabled=false`, and do not use production storage or email credentials). Before starting, see who is affected (numbers written in different forms are not grouped by this query):

```sql
select phone_number, count(*) from public.users
where is_deleted = false and phone_number is not null
group by phone_number having count(*) > 1;
```

Just before the real deploy, create one more Neon branch as a restore point and keep it for a few days. The Free plan's history window is short (6 hours when [the playbook](../../../docs/playbook/neon-backup-restore.md) was written).

### 2.4 Smoke Test Checklist
- [ ] The CI `API` job is green on the pull request, with the integration tests run.
- [ ] On the branch: every file logs `Applied SQL migration`; a second start applies nothing.
- [ ] On the branch: `select cardinality(show_trgm('غسالة'));` is greater than 0 (section 7).
- [ ] After production deploy: `select target, old_value from public.audit_log where action = 'PHONE_CLEARED_DUPLICATE';` and contact the affected sellers.
- [ ] One restore is rehearsed and written in the playbook's rehearsal log (`STORY-062` stays open until then).

### 2.5 Cost & Risk
- $0 on a plan with branching. Cleared numbers and blanked fields can only be recovered from a backup.
- Never edit a migration after it has been applied.

---

## 3. Error Tracking — Sentry (Needed for launch, optional to deploy)

### 3.1 What & Why
- **Story:** `STORY-062`. Errors from API, Web and Mobile, with release and environment. Errors only: no tracing, replay or profiling. With no DSN everything is off and nothing breaks.

### 3.2 Variables
Recommended: **three Sentry projects** (.NET, Next.js, React Native) in one organisation, so each has its own DSN and source maps. One shared project also works.

| Name | Where | Notes |
| :--- | :--- | :--- |
| `SENTRY_DSN_API` | GitHub variable | Becomes `Sentry__Dsn`; release = commit SHA; environment = `Deployment__Environment` |
| `NEXT_PUBLIC_SENTRY_DSN` | GitHub variable (build time) | Browser errors |
| `SENTRY_DSN_WEB` | GitHub variable | Web server errors; falls back to `NEXT_PUBLIC_SENTRY_DSN`. Becomes `SENTRY_DSN` |
| `SENTRY_ORG`, `SENTRY_PROJECT` | GitHub variables | Web source maps |
| `SENTRY_AUTH_TOKEN` | GitHub **secret** | Web source maps; upload happens only when set, then the maps are deleted |
| `EXPO_PUBLIC_SENTRY_DSN` | EAS env | Mobile |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | EAS env (token as a secret) | Mobile source maps: all three or none |

`NEXT_PUBLIC_SENTRY_RELEASE` is set by the workflow; do not set it yourself.

### 3.3 How to obtain
At <https://sentry.io> create the organisation and projects, copy each DSN, and create an auth token allowed to upload releases and source maps. Confirm against Sentry's current documentation.

### 3.4 What is scrubbed
Request bodies, cookies, query strings, secret headers (authorization, cookies, job and client-IP secrets, webhook signature), email addresses, Egyptian phone numbers, tokens and codes. Only the user id is kept. Expected 4xx errors are not sent. Error reporting does not wait for tracking consent; the privacy page says so.

### 3.5 Smoke Test Checklist
- [ ] Force one error in each of API, Web and a real device build.
- [ ] Each event shows the right release and environment, and contains no phone, email or token.
- [ ] Web and Mobile stack traces show real file names.

### 3.6 Cost & Risk
- Free quota is limited (confirm). A crash loop can use it up.
- Scrubbing is pattern based: check real events in the first week.
- Declare crash data in both stores (section 5).

---

## 4. Uptime Alerts and Smoke Test (Right after the first deploy)

### 4.1 Uptime checks
The deploy creates four checks and an email alert each, and only **warns** if something is missing.

| Check | URL | Every |
| :--- | :--- | :--- |
| `jadded-api-live` | API `/health/live` (no database) | 1 min |
| `jadded-web-home` | Web `/` | 1 min |
| `jadded-api-ready` | API `/health/ready` (database) | 5 min |
| `jadded-api-jobs` | API `/health/jobs`, body contains `Healthy` | 5 min |

| Name | Where | Notes |
| :--- | :--- | :--- |
| `ALERT_EMAIL` | GitHub variable | Without it, checks exist but nobody is told |
| `UPTIME_READY_PERIOD_MINUTES` | GitHub variable | 1, 5, 10 or 15; default 5 |

Also enable `monitoring.googleapis.com` and grant the deploy service account `roles/monitoring.editor`. Manual commands: [uptime playbook](../../../docs/playbook/uptime-and-alerts.md).

**The Neon trade-off:** database checks keep waking the database. Even every 5 minutes may stop it from suspending, so watch compute hours after the first week and raise the period if needed. The price of a longer period is a slower alert: a database-only outage takes about 7 minutes to report at 5 minutes.

### 4.2 Smoke test
GitHub → Actions → **Smoke test (on demand)**. It creates a `[SMOKE]` listing, approves it, reveals the contact and cleans up. Inputs: `environment` (`qa`, `staging`, `production`), `api_url`, `web_url`, `allow_production`.

Set in the chosen GitHub environment:

| Name | Kind | Needed |
| :--- | :--- | :--- |
| `SMOKE_API_URL` | variable (or secret) | Always, unless given as `api_url` |
| `SMOKE_ADMIN_EMAIL`, `SMOKE_ADMIN_PASSWORD` | secrets | Always |
| `SMOKE_SELLER_EMAIL`, `SMOKE_SELLER_PASSWORD` | secrets | Account mode (required for production) |
| `SMOKE_DATABASE_URL`, `SMOKE_EMAIL_DOMAIN` | secret, variable | Full mode (registers a new account; **never** production) |
| `SMOKE_WEB_URL` | variable | Optional |
| `PRODUCTION_API_URL` | variable | Recommended, so production hosts are recognised |

There is no QA or Staging deployment today, so for production use account mode with `allow_production`. The seller account needs a verified email, a phone number and a free listing slot. Full mode also needs the WhatsApp OTP flag off.

### 4.3 Smoke Test Checklist
- [ ] Point one check at a path that answers 404, receive the email, set the path back.
- [ ] The smoke workflow ends with "Smoke test passed" and leaves no live `[SMOKE]` listing.

### 4.4 Cost & Risk
- Uptime checks are expected to stay within Google's free allowance (confirm current pricing). The real cost risk is Neon compute.
- The smoke test writes to the live system when run on production. A cleanup failure fails the job and names what was left.

---

## 5. Store Readiness (Needed before the stores)

### 5.1 What & Why
- **Story:** `STORY-060`, `062`, `038`. Full Arabic steps: [store publishing guide](./store-publishing-guide-ar.md).
- New native modules (`@sentry/react-native`, `react-native-compressor`, `expo-video`) and the microphone permission mean **a new store build**. They do not work in Expo Go.

### 5.2 App links
| Name (GitHub variable) | Value |
| :--- | :--- |
| `APPLE_TEAM_ID` | Your Apple Developer Team ID |
| `IOS_BUNDLE_ID` | `com.jadded.app` |
| `ANDROID_PACKAGE_NAME` | `com.jadded.app` |
| `ANDROID_CERT_SHA256` | Comma separated: the Play **app signing** and the EAS **upload** SHA-256 fingerprints |

Web serves `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`; each answers `404` until its pair is set. The app claims the links of the host in EAS `EXPO_PUBLIC_WEB_URL`, so **changing the domain needs a new build**. Enable Associated Domains on the Apple App ID. Fingerprints: Play Console → App signing, and `eas credentials`.

### 5.3 Submit, minimum version, Apple key
- `eas submit --profile production` sends Android to the **internal** track as a **draft**. The Play service-account JSON and the App Store Connect API key stay in EAS credentials, never in git. The first Play upload is manual.
- Admin Portal → `/admin/plans` feature flags: minimum iOS and Android version, and both store links. Empty = nobody is blocked. A version above what is published locks every user out, so raise it only after the new build is live. Raise `version` in `Mobile/app.config.js` for each release.
- Account deletion revokes the Apple sign-in when all of these are set:

| Name | Where |
| :--- | :--- |
| `OAuth__Apple__ClientIds__0` (`com.jadded.app`), `OAuth__Apple__TeamId`, `OAuth__Apple__KeyId` | `CLOUDRUN_API_ENV_VARS` |
| `OAuth__Apple__PrivateKey` | Secret Manager, mapped in `CLOUDRUN_API_SECRETS` (for example `OAuth__Apple__PrivateKey=APPLE_SIGNIN_PRIVATE_KEY:latest`; the secret name is your choice) |

Create the key at Apple Developer → Keys → enable Sign in with Apple, download the `.p8` once. Keep the four default entries when you override `CLOUDRUN_API_SECRETS`. Without the key deletion still works, with a warning in the log.

### 5.4 Reviewer demo accounts
1. Register two ordinary accounts with mailboxes you control and two different phone numbers. There is no backdoor and no fixed password.
2. If WhatsApp verification is required, use **Verify phone** in `/admin/users` (audited).
3. Keep an approved listing on each, plus one from another seller so the reviewer can report and block. Renew before 30 days.
4. Put the credentials only in Play Console and App Store Connect; change the passwords after approval.

### 5.5 Data safety and privacy labels
Declare, in addition to what you already declare: **crash data / diagnostics** (Sentry), **photos**, **videos**, **audio** (video sound), app activity such as contact reveals, user ID, and device ID (push token). All are for app functionality or diagnostics, none for tracking in the mobile app (it has no tracking SDK). Confirm the categories against the current forms.

### 5.6 Smoke Test Checklist
- [ ] Both `.well-known` addresses return JSON on the live site.
- [ ] A listing link tapped in WhatsApp opens the app on a real Android and iPhone.
- [ ] Arabic is right-to-left on a phone set to English; switching language and relaunching keeps it.
- [ ] Camera, photo, microphone and notification explanations appear in both languages.
- [ ] Set a high minimum version on a test build: the update screen appears; then restore it.
- [ ] Delete an account created with Apple; the app disappears from the Apple ID's sign-in list.
- [ ] Block a seller: their listings leave the feed.

### 5.7 Cost & Risk
- Developer accounts: Google Play one-off, Apple yearly (confirm current fees). Each build uses the EAS monthly quota.
- Nothing has been tried on a real device. Test RTL, links, video compression and push before submitting.
- Tablets are disabled on iOS, so no iPad screenshots are needed.

---

## 6. Legal and Policy Pages (Needed before store submission)

### 6.1 What & Why
- **Story:** `STORY-058`. Eight pages in Arabic and English: `/terms`, `/privacy`, `/safety`, `/prohibited-items`, `/contact`, `/about`, `/faq`, `/delete-account`. They are **drafts with a visible banner** and **no lawyer has reviewed them**.

### 6.2 What you must supply
| Item | Where |
| :--- | :--- |
| Support email | GitHub variable `NEXT_PUBLIC_SUPPORT_EMAIL` (hidden while unset) |
| Support WhatsApp | GitHub variable `NEXT_PUBLIC_SUPPORT_WHATSAPP` (hidden while unset) |
| Legal entity name and registered address | `LEGAL_ENTITY` in `Web/src/content/legal/meta.ts` (**code change**, placeholders until then) |
| Email provider actually used in production | `EMAIL_PROVIDER` in the same file (code change) |
| Approval of the text, then remove the banner | `LEGAL_IS_DRAFT = false` in the same file (code change) |

Ask the lawyer to check the processor list in the privacy page: Neon, Google Cloud, Cloudflare R2, the email provider, Meta WhatsApp, Google and Apple sign-in, Expo push with FCM and APNs, GA4, Meta Pixel, Clarity and Sentry, with data processed outside Egypt, and the retention periods.

A material change to the text means bumping the version in **both** `LEGAL_VERSION` (Web) and `LegalDocuments.CurrentVersion` (API, currently `2026-12-25`); every signed-in user is then asked again.

Emailed deletion requests: delete from `/admin/users` (audited) within 30 days.

### 6.3 Smoke Test Checklist
- [ ] All eight pages open signed out in both languages, with your contacts and no placeholder.
- [ ] Registration shows the terms line; an existing account is asked once.
- [ ] The support email and WhatsApp number reach you.

### 6.4 Cost & Risk
- A lawyer's review is the only cost. Publishing drafts to the stores risks rejection and legal exposure.

---

## 7. Search Engines and Search Quality (After the site is public)

### 7.1 What & Why
- **Story:** `STORY-059`, `061`. Sitemap, robots, category and area pages, structured data, thumbnails; Arabic-aware search and sorting.

### 7.2 Configuration
| Name | Where | Notes |
| :--- | :--- | :--- |
| `SITE_URL` | GitHub variable | Used at **build** time (canonical URLs of prerendered pages) and at **runtime**. Redeploy Web after changing it |
| `FileStorage__PublicBaseUrl` + `MEDIA_PUBLIC_ORIGINS` | `CLOUDRUN_API_ENV_VARS`; GitHub variable | Recommended: a custom domain on the **public** bucket; the `r2.dev` address is rate limited |

`robots.txt` allows indexing only when `NEXT_PUBLIC_APP_ENV` is `production`. Only the Arabic version is indexed at launch.

### 7.3 Search Console and `pg_trgm`
1. At <https://search.google.com/search-console> add your domain (a domain property needs a DNS record, so a custom domain makes this much easier).
2. Submit `https://<web-host>/sitemap.xml`. Confirm against Google's current documentation.
3. `pg_trgm` is created by migration `0026`; Neon supports it. Check on your database:

```sql
select cardinality(show_trgm('غسالة'));  -- must be greater than 0
```

If it is 0, the database's locale does not treat Arabic as letters and the search index is not used.

### 7.4 Smoke Test Checklist
- [ ] `/robots.txt` and `/sitemap.xml` answer with your domain, not `run.app` or `localhost`.
- [ ] A listing page passes Google's Rich Results test; a WhatsApp share shows photo and title.
- [ ] Searching `غساله` and `تلاجة` finds `غسالة` and `ثلاجة`; the four sort options work.
- [ ] A sold listing link shows "sold" with similar listings.

### 7.5 Cost & Risk
- $0 besides the domain. Indexing takes days or weeks.
- Photos uploaded before this release keep their original metadata, including possible GPS location; only new uploads are cleaned.
- Changing the normalisation rules later needs a new migration.

---

## 8. Working-Proof Video (Before announcing)

### 8.1 What & Why
- **Story:** `STORY-038`. One optional short video for powered appliances. A listing with a new video is always manually reviewed. Videos are stored privately and played through a signed link that expires in 10 minutes. It needs the private bucket (section 1).

### 8.2 Settings and limits
| Setting | Where | Default |
| :--- | :--- | :--- |
| `Listings.VideoMaxSeconds` | `/admin/plans` settings (runtime) | 30 (5–60) |
| `Listings.VideoMaxMb` | same | 25 (1–25) |
| `FileStorage__VideoReserveBytes` | `CLOUDRUN_API_ENV_VARS` (optional) | 2,000,000,000: the part of `FileStorage__MaxTotalStorageBytes` (9,000,000,000) that videos may not use |
| Which categories allow video | `/admin/categories` | powered appliances |
| `FileStorage__R2__PrivateBucket`, `MEDIA_PRIVATE_ORIGINS` | section 1 | none |

Per user: 3 uploads not yet on a listing, and 10 uploads in 24 hours. Per API instance: 2 uploads at a time. The request itself is capped at 31 MiB.

| Error code | Status | Meaning |
| :--- | :--- | :--- |
| `VIDEO_TOO_LARGE` | 413 | Over the size limit |
| `VIDEO_TYPE_NOT_ALLOWED` | 415 | Not MP4, MOV or WebM |
| `VIDEO_UNREADABLE` | 422 | Duration or video track cannot be read |
| `VIDEO_TOO_LONG` | 422 | Over the duration limit |
| `VIDEO_UPLOAD_LIMIT` | 429 | Per-user upload limit |
| `VIDEO_UPLOAD_BUSY` | 503 | The instance is already taking 2 uploads |
| `VIDEO_NOT_ALLOWED_FOR_CATEGORY` | 409 | The category takes no video |
| `PRIVATE_STORAGE_UNCONFIGURED` | 503 | No private bucket |
| `STORAGE_QUOTA_EXCEEDED` | 503 | Video headroom is full; photos still upload |

When files are deleted (hourly jobs):
- Sold or expired: after 7 days.
- Uploaded but never attached: after 24 hours.
- Replaced, removed by the seller or Admin, or listing rejected: at the next run. **If the listing has an open report, the file is held for 30 days** as evidence.
- Taken down or rejected for reports: after 30 days.

### 8.3 Smoke Test Checklist
- [ ] Record on an iPhone and a low-end Android; upload over mobile data; the listing waits for review.
- [ ] Play it on Android Chrome and iPhone Safari (including an iPhone video uploaded from the web).
- [ ] Remove the video as Admin: the seller sees the reason and the listing stays.

### 8.4 Cost & Risk
- Videos use storage far faster than photos (about 10 MB each).
- **Every new video adds moderation time.** Watch the video for faces, children, documents and home interiors.
- A signed link can be shared by anyone who has it until it expires. A video shows the appliance switches on, not that it has no faults.

---

## 9. Admin Dashboard, Exports and Digest (Once running, $0)

### 9.1 KPI definitions (`/admin`, Cairo calendar days: today, 7, 30)
| KPI | Meaning |
| :--- | :--- |
| New users | Email-verified, non-admin, not deleted accounts created in the period |
| Sign-up sources | The same accounts by `utm_source` (none = `direct`; top 10 + `other`) |
| Active listings, merchant share | Listings visible right now, by account type |
| Awaiting review | Listings pending now, with the oldest |
| Contact reveals | Reveals in the period, and unique listing + user pairs; owner and admin reveals excluded |
| Contacted within 7 days | Share of listings first published 7 days before the period that got a reveal within 7 days; "not enough data" until tracking is old enough |
| Waitlist | Waitlist sign-ups in the period |

Deleting an account removes it from past user figures.

### 9.2 Exports and digest
- Every admin table and the audit log export to CSV (opens in Excel with Arabic). Over **10,000 rows** the export is refused: narrow the filter. Exports are audited and contain personal data.
- One email digest to all active admins when items wait too long, sent by the hourly job. Settings card on `/admin`: enabled (default on), listings 12 h, reports 12 h, payment proofs 6 h, minimum gap 6 h (1–168). It needs the email provider and Cloud Scheduler from Sprint 8.
- WhatsApp and Telegram alerts are not built.

### 9.3 Smoke Test Checklist
- [ ] Open one export in Excel: Arabic is readable and phone columns are not turned into formulas.
- [ ] Set a threshold to 1 hour with an old pending listing: one email arrives after the next hourly run.

---

## 10. Not Yet Verified

- **Video:** migration `0027`, a real phone video and R2 playback have not been tried.
- **Real PostgreSQL:** the integration suite has never run; migrations on your data.
- **Real devices:** RTL, permissions, app links, forced update, Apple revocation, Sentry native builds, video.
- **Real browsers:** Content-Security-Policy with tracking and Google button, no-flash language switching.
- **Real GCP:** the changed `production-cd.yml`, secrets, IAM, uptime checks and alerts, SkiaSharp thumbnails on Cloud Run, client IP forwarding.
- **Real accounts:** R2 private bucket, Sentry, Search Console, store submission, digest emails.
- **Smoke workflow:** never run. GitHub usually offers a manual workflow only once it is on the default branch.
- **Legal text:** no legal review.

---

## 11. Decisions for You to Confirm

These were made during the sprint; say if you want any of them changed.

1. **Explicit sorts are true sorts.** With "newest" or price sorting, a merchant can appear above an individual. Only the default "nearest" puts individuals first.
2. **Videos of sold listings are kept 7 days** (the reactivation window), not deleted at once.
3. **Login throttling can delay a real user for up to 15 minutes** if someone keeps guessing their password: after 5 failures from the same address, or 20 from anywhere. Resetting the password or social sign-in gets them in.
4. **Duplicate phone numbers are cleared** from all but one account when the migration runs.
5. **Tablets are disabled on iOS** (iPads can still run the app in compatibility mode).
6. **Only Arabic is indexed** by search engines at launch.
7. **WhatsApp / Telegram admin alerts are deferred**; email only.

---

## 12. Sprint Status Table (`Needed now | Needed next Sprint | Optional`)

| Integration / Account | Purpose | Status |
| :--- | :--- | :--- |
| **`SITE_URL`** | CORS, links, SEO | **Needed now** *(before the merge)* |
| **`BFF_CLIENT_IP_SECRET`** | Real client IP | **Needed now** |
| **Private R2 bucket** | Payment proofs, videos | **Needed now** |
| **Neon rehearsal + backup branch** | Migrations | **Needed now** *(before the deploy)* |
| **`ALERT_EMAIL` + Monitoring role** | Outage alerts | **Needed now** |
| **Sentry** | Errors | **Needed now** *(for launch; app runs without it)* |
| **Smoke secrets** | End-to-end check | **Needed now** *(after first deploy)* |
| **Support contacts, legal details, lawyer** | Legal pages | **Needed now** *(before the stores)* |
| **App-link variables, Apple key, new EAS build** | Stores | **Needed now** *(for mobile)* |
| **Search Console, R2 custom domain** | Visibility | **Needed now** *(after the domain)* |
| **WhatsApp/Telegram admin alerts** | Notifications | **Optional** *(deferred)* |
