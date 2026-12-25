# Jadded (جَدِّد) — Integrations Master Report (EN)

- **Audit date:** 25 December 2026 — after Sprints 1–9. Includes the video story (`STORY-038`).
- **Arabic twin:** [integrations-master-report-ar.md](./integrations-master-report-ar.md) (same sections, same numbering).
- **Scope:** `API/`, `db/`, `Web/`, `Mobile/`, `.github/workflows/`, `docker-compose.yml`, `Business/docs/integrations/sprint-2…9-integrations.md`.
- **Security rule:** this file contains **no secret values** — names only. Never paste a real key into git, a PR, an issue or this document.
- **How to read "Status":** it describes what the **code and the committed deployment config** do. Whether a value is already set in GitHub, Google Cloud, Expo or a provider dashboard **cannot be seen from the repository** — the "Verify" step of each section is how you confirm it.

- **Launch decisions (`@i-radi`, 24 Dec 2026) reflected below:** launch is **fully free with listing limits**, so no payment integration is needed to go live. When payments open there will be **one gateway only — Paymob first, Kashier only if Paymob cannot be obtained** — and every other payment adapter is removed (`STORY-069`, Sprint 12). Payment rows are therefore `P2 Growth`.
- **Companion documents:** [production go-live checklist (AR)](./production-go-live-checklist-ar.md) · [store publishing guide (AR)](./store-publishing-guide-ar.md) · [Sprints 8–12 stories](../04-jadded-sprints-8-12-roadmap-and-stories.md). Sprint 8 values are detailed in [sprint-8-integrations.md](./sprint-8-integrations.md), Sprint 9 values in [sprint-9-integrations.md](./sprint-9-integrations.md). **Nothing from Sprints 8 and 9 has run on a real device, browser, production-like PostgreSQL, GCP project or provider account.**

| Status | Meaning |
| :--- | :--- |
| `Working` | Real implementation, selected by default, needs no further account |
| `Not Configured` | Real implementation exists; it is dormant or failing until you supply accounts/keys |
| `Partial` | Works for some flows; named gaps remain in code |
| `Stubbed` | Only a fake / log-only implementation is reachable |
| `Missing` | No implementation in the repo |

---

## 1. Master summary table

| # | Integration | Status | Layer | Accounts / services needed | Env var / secret names | Where to set | Priority |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **PostgreSQL / Neon** | Not Configured | API | Neon project (pooled + direct connection) | `DATABASE_URL`, `DIRECT_DATABASE_URL` | Secret Manager → Cloud Run (`--set-secrets`); local: `ConnectionStrings__Database` | **P0 Blocker** |
| 2 | **DB migrations runner** | Working | API | none | `Migrations__Enabled` (=`true`, set by workflow) | hard-coded in `production-cd.yml` | P0 Blocker |
| 3 | **JWT signing + secret encryption** | Not Configured | API | none (generate locally) | `Auth__SigningKey` ← secret `AUTH_SIGNING_KEY`; `Secrets__EncryptionKey` ← secret `SECRETS_ENCRYPTION_KEY` | Secret Manager | **P0 Blocker** |
| 4 | **Bootstrap admin** | Not Configured | API / CI | none | `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_FULLNAME`, secret `BOOTSTRAP_ADMIN_PASSWORD` | GitHub variable or secret; password in Secret Manager | **P0 Blocker** |
| 5 | **Google Cloud Run + Workload Identity** | Not Configured | CI/CD | Billed GCP project, WIF pool, deploy service account | `GCP_PROJECT_ID`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `GCP_REGION`, `CLOUDRUN_API_SERVICE`, `CLOUDRUN_WEB_SERVICE`, `CLOUDRUN_API_SECRETS`, `CLOUDRUN_API_ENV_VARS`, `API_BASE_URL` | GitHub Secrets / Variables | **P0 Blocker** |
| 6 | **GitHub Actions (CI + CD)** | Working | CI/CD | GitHub `production` environment with required reviewer | `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_DEMO_MODE` | GitHub Variables | P0 Blocker |
| 7 | **Cloudflare R2 storage** | Not Configured | API, Web | Cloudflare account, **public and private** buckets, API token | `FileStorage__Provider`, `FileStorage__R2__AccountId`, `__Bucket`, `__PrivateBucket`, `__AccessKeyId`, `__SecretAccessKey`, `FileStorage__PublicBaseUrl`, `MEDIA_PUBLIC_ORIGINS`, `MEDIA_PRIVATE_ORIGINS` (= `https://<account id>.r2.cloudflarestorage.com`) | Secret Manager + `CLOUDRUN_API_ENV_VARS`; GitHub Variables | **P0 Blocker** |
| 8 | **AWS S3 storage (alternative)** | Not Configured | API | AWS account (only if you prefer S3) | `FileStorage__S3__Bucket`, `__Region`, `__AccessKeyId`, `__SecretAccessKey` | same as R2 | P2 Growth |
| 9 | **Local disk storage** | Working (dev only) | API | none | `FileStorage__Provider=local`, `FileStorage__LocalRoot` | local | — |
| 10 | **Email — Resend** | Not Configured | API | Resend account + verified sending domain | `Email__Provider=resend`, `Email__ResendApiKey`, `Email__From`, `Email__TeamInbox` | Secret Manager + `CLOUDRUN_API_ENV_VARS` | **P0 Blocker** |
| 11 | **Email — SMTP (alternative)** | Not Configured | API | any SMTP mailbox | `Email__Provider=smtp`, `Email__Smtp__Host`, `__Port`, `__Username`, `__Password`, `__EnableSsl` | same | P0 (one of 10/11) |
| 12 | **Google Sign-In** | Not Configured | API, Web, Mobile | Google Cloud OAuth clients (Web, Android, iOS) | API `OAuth__Google__ClientIds__0..n`; Web `NEXT_PUBLIC_GOOGLE_CLIENT_ID`; Mobile `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` | `CLOUDRUN_API_ENV_VARS`; GitHub Variable; EAS env | **P0 Blocker** |
| 13 | **Sign in with Apple** | Not Configured (iOS only; none on Web) | API, Mobile | Apple Developer Program + Sign in with Apple key | `OAuth__Apple__ClientIds__0` (= `com.jadded.app`); for revocation on deletion `__TeamId`, `__KeyId`, `__PrivateKey` | `CLOUDRUN_API_ENV_VARS`; private key in Secret Manager | P1 Launch (required once iOS ships) |
| 14 | **Public URLs** | Not Configured | API, Web, Mobile | — (custom domain recommended) | `SITE_URL`, `PublicWeb__BaseUrl`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEB_URL` | GitHub Variable `SITE_URL` (passed to Web and API by the workflow); EAS env | **P0 Blocker** |
| 15 | **Manual payments (InstaPay / Vodafone Cash)** | Working — needs data entry | API, Web, Mobile | your own InstaPay address + wallet | `app_settings`: `Payment.InstaPayAddress`, `Payment.InstaPayBeneficiary`, `Payment.VodafoneCashNumber`, `Payment.ManualReviewSlaTextAr/En` | Admin Portal `/admin/payments` | P2 Growth (deferred — launch is free) |
| 16 | **Paymob (Egypt)** | Not Configured — never run against sandbox | API | Paymob merchant account | `PaymentProviders__PaymobEg__SecretKey`, `__PublicKey`, `__HmacSecret`, `__IntegrationId`, `__BaseUrl` | Secret Manager + `CLOUDRUN_API_ENV_VARS` | P2 Growth — **first choice** for the single gateway |
| 17 | **Kashier (Egypt)** | Not Configured | API | Kashier merchant account | `PaymentProviders__KashierEg__ApiKey`, `__SecretKey`, `__MerchantId`, `__Mode`, `__BaseUrl` | same | P2 Growth — **fallback only** if Paymob is unobtainable; otherwise removed |
| 18 | **Moyasar / Paymob KSA / payouts** | Stubbed (adapters unreachable) | API | — | — | — | Not needed |
| 19 | **Stub payment provider** | Working (dev only; blocked in Production) | API | none | `TestTools__Enabled`, `PaymentProviders__UseStubWhenUnconfigured`, `PaymentProviders__StubWebhookSecret` | local | — |
| 20 | **Expo Push (server)** | Partial | API | none (Expo push service) | `Push__ExpoUrl`, `Push__BatchSize` | defaults | P1 Launch |
| 21 | **Push on device (FCM / APNs)** | Not Configured | Mobile | Firebase project (Android), Apple Developer (iOS) | EAS file secret `GOOGLE_SERVICES_JSON`; FCM V1 key and APNs key in EAS credentials | EAS | P1 Launch |
| 22 | **Meta WhatsApp OTP** | Not Configured — feature flag off | API | Meta Business + WhatsApp Business Account + approved template | `Whatsapp__PhoneNumberId`, `Whatsapp__AccessToken`, `Whatsapp__OtpTemplateName`, `Whatsapp__OtpTemplateLanguage`, `Whatsapp__ApiVersion` | Secret Manager + `CLOUDRUN_API_ENV_VARS`; flag in Admin Portal | P1 Launch |
| 23 | **Scheduled jobs (Cloud Scheduler)** | Not Configured — code and workflow ready | API / CI | Cloud Scheduler + Secret Manager | `JOBS_TRIGGER_SECRET` (→ `Jobs__TriggerSecret`), `GCP_SCHEDULER_REGION`; `Jobs__Enabled` stays `false` | Secret Manager; GitHub Variable | **P0 Blocker** |
| 24 | **Expo EAS Build** | Partial | CI/CD, Mobile | Expo account (`radialprofs-team`), Play Console, Apple Developer | `EXPO_TOKEN`; EAS env (rows 12, 14, 21) | GitHub Secret; expo.dev | P1 Launch |
| 25 | **EAS Submit / OTA updates** | Submit: Not Configured; OTA: Missing | Mobile | Play service account, App Store Connect API key | — (credentials kept in EAS; `submit.production`: Android internal track, draft) | EAS | P1 Launch |
| 26 | **Universal / app links** | Not Configured — code ready | Mobile, Web | Apple Developer, Play Console | `APPLE_TEAM_ID`, `IOS_BUNDLE_ID`, `ANDROID_PACKAGE_NAME`, `ANDROID_CERT_SHA256`; EAS `EXPO_PUBLIC_WEB_URL` | GitHub Variables; EAS | P1 Launch |
| 27 | **Analytics (GA4 / Meta Pixel / Clarity)** | Not Configured (Web only; no mobile SDK) | Web | GA4 property, Meta Pixel, Clarity project | `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `NEXT_PUBLIC_CLARITY_PROJECT_ID` | GitHub Variables (build-time) | **P0 for paid ads** |
| 28 | **Error tracking (Sentry)** | Not Configured — code ready | API, Web, Mobile | Sentry org, 3 projects recommended | `SENTRY_DSN_API`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN_WEB`, `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | GitHub Variables + secret; EAS | P1 Launch |
| 29 | **Logging / health / smoke test** | Partial | API, CI | Cloud Logging (automatic) | `/health/live`, `/health/ready`, `/health/jobs`; `SMOKE_*` | GitHub environments | P1 Launch |
| 30 | **Uptime monitoring and alerts** | Not Configured — workflow ready | DevOps | GCP Cloud Monitoring | `ALERT_EMAIL`, `UPTIME_READY_PERIOD_MINUTES`; role `roles/monitoring.editor` | GitHub Variables; IAM | P1 Launch |
| 31 | **Database backups** | Not Configured (relies on Neon plan) | DevOps | Neon | — | Neon console | P1 Launch |
| 32 | **Rate limiting / cache** | Partial (in-memory, per instance) | API | Redis only if scaling past 1–2 instances | `RateLimit__PermitsPerMinute`, `__AuthPermitsPerMinute`, `__ContactRevealPermitsPerHour` | `CLOUDRUN_API_ENV_VARS` | P2 Growth |
| 33 | **CORS** | Working — Production refuses to start without https origins | API, CI | — | `SITE_URL`, `CORS_EXTRA_ORIGINS`, `Cors__AllowedOrigins__0..n` | GitHub Variables; `CLOUDRUN_API_ENV_VARS` overrides | **P0 Blocker** |
| 34 | **Bot protection (reCAPTCHA / Turnstile)** | Missing | Web, API | Cloudflare Turnstile | proposed: `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `Turnstile__SecretKey` | — | P2 Growth |
| 35 | **Maps / device geolocation** | Missing (by design: seeded district coordinates) | — | — | — | — | P2 Growth |
| 36 | **Custom domain / CDN** | Missing | DevOps | domain registrar + Cloudflare DNS | — | Cloud Run domain mapping; R2 custom domain | P1 Launch |
| 37 | **OpenRouter AI** | Stubbed for the product (client exists, nothing calls it) | API | OpenRouter account (Phase 2 only) | `Ai__OpenRouterApiKey`, `Ai__DefaultModel`, `Ai__VisionModel`, `Ai__BaseUrl` | Secret Manager | P2 Growth |
| 38 | **Frankfurter FX** | Stubbed for the product (client exists, nothing calls it) | API | none | `ExchangeRates__BaseUrl` | — | Not needed (EGP only) |
| 39 | **Twilio SMS** | Stubbed for the product (verifier registered, nothing calls it) | API | — | `Sms__TwilioAccountSid`, `__TwilioAuthToken`, `__TwilioVerifyServiceSid` | — | Not needed (BRD: no SMS OTP) |
| 40 | **Firebase (`.firebaserc`)** | Leftover — no Firebase SDK in the repo | — | — | — | — | Clean-up |
| 41 | **Play Console / App Store Connect** | Not Configured (no store listing assets) | Mobile | Google Play developer account ($25), Apple Developer ($99/yr) | minimum app version and store links (Admin Portal) | store consoles; `/admin/plans` | P1 Launch |
| 42 | **Client IP forwarding (BFF)** | Not Configured | API, Web | — | secret `BFF_CLIENT_IP_SECRET` (→ `Bff__ClientIpSecret`) | Secret Manager, readable by both services | **P0 Blocker** |
| 43 | **Legal pages and support contacts** | Partial (drafts, no legal review) | Web, Mobile | lawyer review | `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_WHATSAPP`; `Web/src/content/legal/meta.ts` | GitHub Variables; code | P1 Launch |
| 44 | **Search engines (SEO)** | Not Configured — code ready | Web | Google Search Console | `SITE_URL` | GitHub Variable | P1 Launch |
| 45 | **Arabic search (`pg_trgm`)** | Working in code, unverified on Neon | db | Neon | — (migration `0026`) | — | P1 Launch |

---

## 2. What works today, what is mocked, what is missing

### 2.1 Already working in code (no further development needed — only keys)
- Database access, automatic migrations at API start (`API/src/Jadded.Persistence/DatabaseMigrator.cs`), advisory-locked and checksummed.
- Storage adapters for R2, S3 and local disk (`API/src/Jadded.Infrastructure/Files/`).
- Email through SMTP **or** Resend, with AR/EN templates for the registration OTP, listing needs-revision / rejected / suspended, ban, and four subscription events.
- Google and Apple ID-token verification against the providers' JWKS (`API/src/Jadded.Infrastructure/Auth/ExternalIdentityVerifier.cs`).
- Paymob EG and Kashier EG checkout + signed webhooks (`POST /api/webhooks/payments/{provider}`), idempotent, amount- and currency-checked.
- Manual InstaPay / Vodafone Cash proofs with an admin review queue — **needs no external account**.
- Expo push sending and device-token registration.
- Meta WhatsApp OTP gateway.
- Forgot / reset / change password (Sprint 8).
- Listing notifications by email and push in the user's stored language (Sprint 8).
- External job trigger `POST /api/internal/jobs/run` and the Cloud Scheduler workflow step (Sprint 8).
- Web consent banner, GA4 / Meta Pixel / Clarity loading and first-touch UTM capture (Sprint 8).
- Free launch mode, listing renewal, Borg El Arab neighbourhoods with district admin, client-side photo compression (Sprint 8).
- CI (3 test jobs) and CD (Cloud Run API + Web, Workload Identity, manual approval gate).
- Sprint 9: security headers and CSP, private payment proofs, login throttling, user blocks, edit profile, admin KPIs, audit search, CSV exports, pending-work email digest, legal pages (drafts) with recorded acceptance, sitemap, landing pages, thumbnails, Arabic-aware search and sorting, optional Sentry, uptime step, smoke workflow, real-PostgreSQL tests in CI.

### 2.2 Mocked / stubbed / dormant
| Item | Reality | File |
| :--- | :--- | :--- |
| Listing notifications when email or push is not configured | Failures are logged and swallowed; no retry | `API/src/Jadded.Application/Features/Listings/ListingNotificationDispatcher.cs` |
| Stub payment provider | Usable only when `TestTools:Enabled=true`; startup validation forbids that in Production | `API/src/Jadded.Infrastructure/Payments/StubPaymentProviderAdapter.cs` |
| `Email:Provider=log` | Development only; any unknown provider value silently drops mail (`NoOpEmailSender`) | `API/src/Jadded.Infrastructure/Email/EmailSenders.cs` |
| WhatsApp OTP in Development | Logs the code instead of sending | `API/src/Jadded.Application/Features/Auth/WhatsappOtpService.cs` |
| Web demo mode | `NEXT_PUBLIC_DEMO_MODE=true` returns in-memory data, accepts **any** login and gives `admin@jadded.eg` the Admin role | `Web/src/app/api/auth/[action]/route.ts` |
| OpenRouter, Frankfurter, Twilio, Moyasar, Paymob KSA, payouts, PDF renderer, Excel exporter | Clients exist; **no feature calls them** | `API/src/Jadded.Infrastructure/` |

### 2.3 Should be added (not in the repo)
Custom domain · bot protection · OTA updates · mobile install attribution · in-app notification inbox · invoices/receipts · user reports · removing metadata from photos uploaded before Sprint 9.

### 2.4 Defects found while auditing the integrations
1. **Fixed in Sprint 8:** scheduled work runs through Cloud Scheduler (`Jobs__Enabled` stays `false`), and listings can be renewed. Unverified against real GCP.
2. **Fixed in Sprint 8:** the workflow passes the `SITE_URL` variable to Web and, as `PublicWeb__BaseUrl`, to the API. If it is unset, email links use the default `https://jadded.eg`.
3. **Fixed in Sprint 8:** the bootstrap password comes from Secret Manager. Old Cloud Run revisions may still show an earlier plain value.
4. **Setting `CLOUDRUN_API_SECRETS` replaces the whole default list** (only the job and bootstrap secrets are appended automatically). If you add R2 or email secrets and forget to repeat the four defaults, the API loses its database and signing key.
5. **Paymob is "configured" as soon as `SecretKey` + `BaseUrl` exist.** A missing `PublicKey` yields a null checkout URL; a missing `HmacSecret` makes every webhook return `401`.
6. **R2 fails on first upload, not at boot.** A deploy with missing R2 values looks healthy until the first seller uploads a photo.
7. **Production defaults to `Email:Provider=smtp` with an empty host.** Until email is configured, nobody can finish an email/password signup or reset a password, and listing emails are not delivered.
8. **Fixed in Sprint 8:** an EAS `production` build now fails unless `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_WEB_URL` are https and not local. Preview builds are not checked.
9. **Fixed in Sprint 9:** payment-proof screenshots are served only to their owner or an Admin from a private bucket; without `FileStorage__R2__PrivateBucket` new uploads are refused.
10. **Default region is `us-east1`** — far from Egypt. `europe-west1` or `me-central1` would cut latency.
11. **Fixed:** the Web and Mobile env example files now list the missing variables.
12. **Docs vs code:** `sprint-3` names `GET /api/geo/governorates` (real: `/api/geo/catalog`, `/api/geo/active`); `sprint-4` uses the domain `media.gaddid.app` and says R2 fails "at startup"; `sprint-2/3` list OpenRouter as needed in Sprint 5 (unused).

---

## 3. Where each kind of value goes

| Destination | How | Used for |
| :--- | :--- | :--- |
| **Local `.env` / user-secrets** | `Web/.env.local`, `Mobile/.env`, `API/src/Jadded.Api/appsettings.Development.json` or `dotnet user-secrets` | Development only |
| **Google Secret Manager** | Create the secret, then reference it through the GitHub Variable `CLOUDRUN_API_SECRETS` | Every API secret |
| **Cloud Run env (non-secret)** | GitHub Variable `CLOUDRUN_API_ENV_VARS` | Non-secret API settings |
| **GitHub Secrets** | Repo → Settings → Secrets and variables → Actions → Secrets | Deploy identity, `EXPO_TOKEN` |
| **GitHub Variables** | Same page → Variables | Service names, regions, `SITE_URL`, bootstrap admin email/name, build-time Web variables |
| **EAS** | expo.dev → project → Environment variables / Credentials | Everything the mobile app needs at build time |
| **Admin Portal** | `/admin/payments`, `/admin/plans`, `/admin/geo`, `/admin/users` | Manual-payment details, free-launch limits and flags, district coordinates, per-seller limit override |

**Format of `CLOUDRUN_API_ENV_VARS`** — one line, pairs separated by `|` (the workflow uses `|` as the delimiter, so a value must not contain `|`):

```text
PublicWeb__BaseUrl=https://<web-host>|Email__Provider=resend|Email__From=Jadded <no-reply@<your-domain>>|FileStorage__R2__Bucket=<bucket>|OAuth__Google__ClientIds__0=<web-client-id>|OAuth__Google__ClientIds__1=<ios-client-id>|Cors__AllowedOrigins__0=https://<web-host>
```

**Format of `CLOUDRUN_API_SECRETS`** — comma-separated `ENV_NAME=SECRET_NAME:latest`. Always keep the four defaults and append yours:

```text
DATABASE_URL=DATABASE_URL:latest,DIRECT_DATABASE_URL=DIRECT_DATABASE_URL:latest,Auth__SigningKey=AUTH_SIGNING_KEY:latest,Secrets__EncryptionKey=SECRETS_ENCRYPTION_KEY:latest,FileStorage__R2__AccountId=R2_ACCOUNT_ID:latest,FileStorage__R2__AccessKeyId=R2_ACCESS_KEY_ID:latest,FileStorage__R2__SecretAccessKey=R2_SECRET_ACCESS_KEY:latest,Email__ResendApiKey=RESEND_API_KEY:latest
```

The Cloud Run runtime service account needs the role **Secret Manager Secret Accessor** on each secret.

---

## 4. Step-by-step setup — P0 blockers (do these in order)

### 4.1 Neon PostgreSQL
1. Open <https://console.neon.tech>, create a project (region closest to your Cloud Run region), database `jadded`.
2. Copy **two** connection strings: the **pooled** one and the **direct** one.
3. In <https://console.cloud.google.com/security/secret-manager> create secrets `DATABASE_URL` (pooled) and `DIRECT_DATABASE_URL` (direct).
4. **Before the production deploy**, apply the migrations on a Neon branch: run the API locally with `ConnectionStrings__Database` and `ConnectionStrings__DirectDatabase` pointing at the branch ([Sprint 8 briefing](./sprint-8-integrations.md) section 2). Then deploy; migrations `0001`–`0027` run automatically at API start. CI, and so the first real-PostgreSQL run of the migrations, happens when the pull request is opened, not on a branch push.
5. **Verify:** `GET https://<api-host>/health/ready` returns healthy; in the Neon SQL editor, `select count(*) from schema_migrations;` shows the applied files. Migrations from `0011` on have never been run against production-like data; `0013` drops the sample `products` and `items` tables, and `0021`, `0022` and `0026` change existing data ([Sprint 9 briefing](./sprint-9-integrations.md) section 2).
6. Enable point-in-time restore / branch backups in the Neon console and note the retention of your plan.

### 4.2 Signing key and encryption key
1. Generate two independent random values locally — never reuse the development values from `appsettings.Development.json`:

```powershell
[Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))
```

```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

2. Store the first as secret `AUTH_SIGNING_KEY` (at least 32 bytes) and the second as `SECRETS_ENCRYPTION_KEY` (must be base64 of exactly 32 bytes).
3. **Verify:** the API starts in Production (startup validation rejects a short or development signing key and a malformed encryption key).
4. Rotating `AUTH_SIGNING_KEY` signs every user out. Rotating `SECRETS_ENCRYPTION_KEY` makes previously encrypted values unreadable.

### 4.3 Google Cloud Run + Workload Identity Federation
1. In <https://console.cloud.google.com> create or choose a **billed** project. Enable the Cloud Run, Cloud Build, Artifact Registry, Secret Manager and IAM Credentials APIs.
2. Create a deploy service account with roles Cloud Run Admin, Cloud Build Editor, Artifact Registry Admin, Service Account User, Storage Admin.
3. Create a Workload Identity Pool + GitHub provider restricted to the repository `i-radi/jadded`, and allow it to impersonate the deploy service account.
4. In GitHub → Settings → Secrets and variables → Actions add secrets `GCP_PROJECT_ID`, `GCP_WORKLOAD_IDENTITY_PROVIDER` (full resource name), `GCP_SERVICE_ACCOUNT` (e-mail).
5. Add variable `GCP_REGION` (recommended `europe-west1`; the default is `us-east1`).
6. In GitHub → Settings → Environments create `production` with yourself as required reviewer.
7. **Verify:** a push to `Production` shows the two deploy jobs waiting for approval; after approval the log prints `Deployed Backend API URL`. If the three GCP values are missing the workflow **passes without deploying** — a green run is not proof of a deployment.

### 4.4 Bootstrap admin
1. Set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_FULLNAME` in GitHub (variable or secret).
2. Create the **Secret Manager** secret `BOOTSTRAP_ADMIN_PASSWORD` (long, unique, no trailing newline); the runtime service account needs access. With the email set and the secret missing, the deployment fails.
3. Delete the old GitHub secret `BOOTSTRAP_ADMIN_PASSWORD`; it is no longer read. Changing the secret later does not change an existing admin's password.
4. **Verify:** sign in at `https://<web-host>/login` and open `/admin`.

### 4.5 Cloudflare R2
1. <https://dash.cloudflare.com> → R2 → create bucket (for example `jadded-media`).
2. R2 → Manage API Tokens → create a token with **Object Read & Write** limited to that bucket. Note the Account ID, Access Key ID and Secret Access Key.
3. Create secrets `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and append them to `CLOUDRUN_API_SECRETS` as shown in section 3.
4. Add `FileStorage__R2__Bucket=<bucket>` to `CLOUDRUN_API_ENV_VARS`. `FileStorage__Provider` is already `r2` in Production.
5. Create a **second, private** bucket (no public access) for payment proofs and videos, give the token Object Read & Write on both, and add `FileStorage__R2__PrivateBucket=<name>`.
6. Recommended: connect a custom domain to the **public** bucket only, set `FileStorage__PublicBaseUrl` and the GitHub variable `MEDIA_PUBLIC_ORIGINS`.
7. **Verify:** create a listing with three photos on the production web app; the photos display on the listing page and objects appear in the bucket.

### 4.6 Email (Resend recommended)
1. <https://resend.com/domains> → add and verify your sending domain (SPF + DKIM DNS records). Without a domain you can only send to your own address.
2. <https://resend.com/api-keys> → create a key with sending access.
3. Create secret `RESEND_API_KEY`; append `Email__ResendApiKey=RESEND_API_KEY:latest` to `CLOUDRUN_API_SECRETS`.
4. Add to `CLOUDRUN_API_ENV_VARS`: `Email__Provider=resend`, `Email__From=<name> <no-reply@your-domain>`, `Email__TeamInbox=<your inbox>`.
5. SMTP alternative: `Email__Provider=smtp`, `Email__Smtp__Host`, `Email__Smtp__Port`, `Email__Smtp__Username`, `Email__Smtp__EnableSsl`, and the secret `Email__Smtp__Password`.
6. **Verify:** register a new email/password account; the 6-digit code arrives within a minute and is not in spam. Then use `/forgot-password` (code valid 10 minutes) and approve a listing to see its email.

### 4.7 Google Sign-In
1. <https://console.cloud.google.com/apis/credentials> → configure the OAuth consent screen (External, app name Jadded, support email, privacy-policy URL) and publish it.
2. Create three OAuth client IDs:
   - **Web application** — Authorized JavaScript origins: `https://<web-host>` (and `http://localhost:3000` for development). No redirect URI is needed: the app exchanges an ID token at `POST /api/auth/oauth/google`.
   - **Android** — package `com.jadded.app` plus the SHA-1 of the EAS upload keystore (`eas credentials`) and, after the first Play upload, the Play App Signing SHA-1.
   - **iOS** — bundle ID `com.jadded.app`.
3. Set:
   - API (`CLOUDRUN_API_ENV_VARS`): `OAuth__Google__ClientIds__0=<web client id>`, `OAuth__Google__ClientIds__1=<ios client id>`.
   - Web (GitHub Variable, build-time): `NEXT_PUBLIC_GOOGLE_CLIENT_ID=<web client id>`.
   - Mobile (EAS env): `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` (the reversed iOS client ID).
4. **Verify:** the Google button is visible on `/login` (it is hidden when the variable is empty); signing in creates a user; the API no longer answers `503 OAUTH_PROVIDER_UNCONFIGURED`.

### 4.8 Public URLs
1. Decide the public web address (Cloud Run URL now, or a custom domain — section 6.6).
2. Set `PublicWeb__BaseUrl=https://<web-host>` in `CLOUDRUN_API_ENV_VARS` (used for share links and the payment return URL `{PublicWeb__BaseUrl}/subscription/callback`).
3. Set the GitHub **variable** `SITE_URL=https://<web-host>`. The workflow passes it to Web as `SITE_URL` and to the API as `PublicWeb__BaseUrl` (a `PublicWeb__BaseUrl` already in `CLOUDRUN_API_ENV_VARS` wins).
4. Set EAS env `EXPO_PUBLIC_API_URL=https://<api-host>` and `EXPO_PUBLIC_WEB_URL=https://<web-host>`.
5. **Verify:** share a listing to WhatsApp — the preview shows the photo, title and price and the link opens the production site.

### 4.9 Manual payments
> **Deferred.** Launch is free and paid plans are hidden behind a feature flag (`STORY-055`), so this step is not required to go live. Keep it for the day payments open.

1. Sign in as admin → `/admin/payments` → fill the InstaPay address, beneficiary name, Vodafone Cash number and the review-time text.
2. **Verify:** as a seller, open `/pricing`, choose a plan, submit a transfer reference and screenshot, approve it as admin; the quota changes immediately.

### 4.10 Scheduled jobs (Cloud Scheduler)
1. Enable `cloudscheduler.googleapis.com`. Create secret `JOBS_TRIGGER_SECRET` (32+ characters, no spaces, commas or newline), from Git Bash or Cloud Shell, not PowerShell:

```bash
openssl rand -hex 32 | tr -d '\n' | gcloud secrets create JOBS_TRIGGER_SECRET --data-file=- --project=<PROJECT_ID>
```

2. Grant `roles/secretmanager.secretAccessor` on it to the runtime and deploy service accounts, and `roles/cloudscheduler.admin` to the deploy service account. Set `GCP_SCHEDULER_REGION` only if needed.
3. Deploy. The workflow creates or updates `<api-service>-scheduled-jobs` (hourly, `Africa/Cairo`, `POST /api/internal/jobs/run`, header `X-Jobs-Secret`). **A missing permission only warns**; then run:

```bash
gcloud scheduler jobs create http jadded-api-scheduled-jobs --project=<PROJECT_ID> --location=<REGION> --schedule='0 * * * *' --time-zone=Africa/Cairo --uri=https://<api-host>/api/internal/jobs/run --http-method=POST --attempt-deadline=300s --headers=X-Jobs-Secret=<VALUE_OF_JOBS_TRIGGER_SECRET>
```

4. **Verify:** `gcloud scheduler jobs run jadded-api-scheduled-jobs --location=<REGION>` succeeds. Without the header the endpoint answers `401`.

---

## 5. Step-by-step setup — P1 launch

### 5.1 Paymob (online card / wallet checkout)
> **Deferred, single-gateway rule.** Not needed for the free launch. Try Paymob first; only if a merchant account cannot be obtained, use Kashier instead (same steps with the Kashier variables and `https://<api-host>/api/webhooks/payments/kashier`). Whichever is chosen becomes the only gateway and the other is removed from the code (`STORY-069`). Starting the merchant application early is still worthwhile, because approval can take time.

1. Create a merchant account at <https://accept.paymob.com> and complete business verification. Developer docs: <https://developers.paymob.com>.
2. From the dashboard collect: Secret Key, Public Key, HMAC secret, and the Integration ID of the card integration (test mode first).
3. Secrets: `PaymentProviders__PaymobEg__SecretKey`, `PaymentProviders__PaymobEg__HmacSecret`. Env: `PaymentProviders__PaymobEg__PublicKey`, `PaymentProviders__PaymobEg__IntegrationId`. Set **all four** (defect 5).
4. Register the **transaction processed callback**: `https://<api-host>/api/webhooks/payments/paymob`.
5. Customer return URL is produced by the API: `https://<web-host>/subscription/callback`.
6. **Verify in test mode before going live:** pay for the `توضيب` plan with a test card → the callback page shows success and the plan is Active for 30 days; re-send the callback → nothing changes; alter the `hmac` → `401`. Also confirm that `obj.order.merchant_order_id` carries the reference sent at checkout — this has never been observed against a real Paymob callback.

### 5.2 Meta WhatsApp OTP
1. <https://business.facebook.com> → create/verify the business. <https://developers.facebook.com/apps> → create an app with the WhatsApp product, add a WhatsApp Business Account and register a sender phone number.
2. WhatsApp Manager → Message templates → create an **Authentication** template named `jadded_otp`, language Arabic (`ar`), with the copy-code button; wait for approval.
3. Business settings → System users → create a system user and generate a permanent token with `whatsapp_business_messaging`.
4. Secret: `Whatsapp__AccessToken`. Env: `Whatsapp__PhoneNumberId`, `Whatsapp__OtpTemplateName=jadded_otp`, `Whatsapp__OtpTemplateLanguage=ar`.
5. Only then switch on `Auth.RequireWhatsAppOtpOnFirstListing` in `/admin/plans`. Turning the flag on without an approved template blocks every unverified seller with `WHATSAPP_OTP_UNAVAILABLE`.
6. No inbound webhook is needed: `Whatsapp__VerifyToken` and `Whatsapp__AppSecret` exist in the options but nothing uses them.
7. **Verify:** an unverified seller submitting a listing receives a WhatsApp code and can complete the submission.

### 5.3 Push notifications on devices
1. <https://console.firebase.google.com> → create a project → add an Android app with package `com.jadded.app` → download `google-services.json`.
2. Upload it as the EAS **file** secret `GOOGLE_SERVICES_JSON`. Create an FCM V1 service-account key and upload it under EAS → Credentials → Android.
3. iOS: EAS creates the APNs key during the iOS build (requires the Apple Developer account).
4. Build a new binary — older builds do not contain `expo-notifications`.
5. **Verify:** sign in on a real device, allow notifications → a row appears in `device_push_tokens`; approve a manual payment proof for that user → a push arrives. Since Sprint 8 push is also sent for listing events (approved, needs revision, rejected, suspended, taken down, restored, expiring, expired); tapping one opens **My listings**.

### 5.4 Sign in with Apple
1. <https://developer.apple.com/account/resources/identifiers/list> → App ID `com.jadded.app` → enable **Sign in with Apple**.
2. Env: `OAuth__Apple__ClientIds__0=com.jadded.app`. To revoke Apple access when an account is deleted, also create a Sign in with Apple `.p8` key and set `OAuth__Apple__TeamId`, `__KeyId` (env) and `__PrivateKey` (Secret Manager).
3. **Verify:** sign in on a TestFlight build. There is no Apple button on the web.

### 5.5 Expo EAS and the stores
1. <https://expo.dev> → project `jadded` (owner `radialprofs-team`). Create an access token and store it as GitHub secret `EXPO_TOKEN`.
2. Define every `EXPO_PUBLIC_*` variable for the `production` environment on expo.dev (rows 12 and 14). A production build fails without the two URLs. Sprints 8 and 9 added native modules (`expo-image`, `expo-image-manipulator`, `@sentry/react-native`, `react-native-compressor`, `expo-video`), so **a new store build is required**.
3. Trigger `deploy-mobile-eas.yml` manually or push a `mobile-v*` tag. The free tier allows roughly 15 Android + 15 iOS builds a month.
4. Google Play (<https://play.google.com/console>): a new personal account must run a closed test with 12 testers for 14 days before production access. You also need a hosted privacy-policy URL, the account-deletion URL (`https://<web-host>/delete-account`) and the Data Safety form.
5. App Store (<https://appstoreconnect.apple.com>): digital subscriptions and boosts sold through an external browser or manual transfer conflict with App Review guideline 3.1.1 — decide before submitting (hide purchasing on iOS, or add in-app purchase).
6. **Verify:** the installed production build reaches the production API (not `localhost`) and shows the Google button.

### 5.6 Observability
1. **Uptime:** created by the deploy (four checks, email alerts). Set `ALERT_EMAIL`, enable `monitoring.googleapis.com`, grant `roles/monitoring.editor`. Database checks every 5 minutes may keep Neon awake; `UPTIME_READY_PERIOD_MINUTES` relaxes them.
2. **Error tracking:** create the Sentry projects and set the variables in row 28. Bodies, cookies, secret headers, emails, phones and tokens are scrubbed.
3. **Smoke test:** run the on-demand workflow after the first deploy (`SMOKE_*` names in the [Sprint 9 briefing](./sprint-9-integrations.md) section 4).
4. **Logs:** API logs are JSON on stdout and appear in Cloud Logging automatically; server errors are also stored in the `error_logs` table for 7 days.

### 5.7 CORS
The workflow sets the origins from `SITE_URL` (plus `CORS_EXTRA_ORIGINS`), or from the existing Web service URL. A `Cors__AllowedOrigins` value in `CLOUDRUN_API_ENV_VARS` overrides both. With no https origin the API does not start in Production.

---

## 6. Step-by-step setup — to be built, then configured

### 6.1 Analytics for paid campaigns (built in Sprint 8, needs IDs)
1. GA4: <https://analytics.google.com> → property + Web data stream → copy the Measurement ID. Turn **off** the Enhanced Measurement option "Page changes based on browser history events".
2. Meta Pixel: <https://business.facebook.com/events_manager> → copy the Pixel ID. Keep automatic advanced matching **off**. Domain verification needs a custom domain.
3. Clarity: <https://clarity.microsoft.com> → copy the project ID and use the strictest masking mode.
4. Set GitHub Variables `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `NEXT_PUBLIC_CLARITY_PROJECT_ID`, then redeploy (build-time values). Confirm provider steps against current documentation.
5. Tools load only after Accept (remembered 180 days, like Decline) and never on `/admin` or `/account`. UTM is stored for 90 days, first touch, e.g. `https://<web-host>/?utm_source=facebook&utm_medium=paid_social&utm_campaign=borg_el_arab_residents&utm_content=video_ar_01`.
6. **Verify:** no provider requests before Accept; afterwards Meta Pixel Helper shows `PageView` and `CompleteRegistration`, and GA4 Realtime shows your visit.

### 6.2 Universal links / app links (built in Sprint 9, needs values)
Set `APPLE_TEAM_ID`, `IOS_BUNDLE_ID`, `ANDROID_PACKAGE_NAME`, `ANDROID_CERT_SHA256` (Play app signing and EAS upload fingerprints), enable Associated Domains on the App ID, and build with the public `EXPO_PUBLIC_WEB_URL`. Changing the domain needs a new build.

### 6.3 In-app notification inbox (Sprint 10)
Email and push for listing events and the stored user language were delivered in Sprint 8. The in-app inbox is still to be built.

### 6.4 Bot protection (P2)
Cloudflare Turnstile (<https://dash.cloudflare.com> → Turnstile) on registration, login and the waitlist form.

### 6.5 Redis (P2)
Only when you run more than two instances: rate limits and the ban/session cache are per instance today.

### 6.6 Custom domain (recommended before paid ads)
1. Buy the domain; put DNS on Cloudflare.
2. Cloud Run → Manage custom domains → map `<domain>` to `jadded-web` and `api.<domain>` to `jadded-api` (domain mapping is not available in every region — check before choosing the region; otherwise use a load balancer or Firebase Hosting rewrite).
3. Update `PublicWeb__BaseUrl`, `SITE_URL`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEB_URL` (then a new mobile build), `Cors__AllowedOrigins__0` if set by hand, Search Console, the Google OAuth JavaScript origin, the Paymob callback, the Resend sending domain and the Meta domain verification.

---

## 7. Callback and webhook URLs (single reference)

| Purpose | URL | Registered at | Verification |
| :--- | :--- | :--- | :--- |
| Paymob transaction callback | `https://<api-host>/api/webhooks/payments/paymob` | Paymob dashboard | HMAC-SHA512 of the documented `obj` fields vs `?hmac=` |
| Kashier webhook | `https://<api-host>/api/webhooks/payments/kashier` | Kashier dashboard | HMAC-SHA256 with the Payment API Key vs `x-kashier-signature` |
| Checkout return page | `https://<web-host>/subscription/callback` | generated by the API | polls the subscription status |
| Google sign-in | JavaScript origin `https://<web-host>` | Google Cloud Console | ID token → `POST /api/auth/oauth/google` |
| Apple sign-in | — (native) | Apple Developer | ID token → `POST /api/auth/oauth/apple` |
| Account deletion (store requirement) | `https://<web-host>/delete-account` | Play Console / App Store Connect | — |
| Privacy policy / terms | `https://<web-host>/privacy`, `/terms` | stores, Google consent screen, Meta | — |
| Scheduled jobs trigger | `https://<api-host>/api/internal/jobs/run` | Cloud Scheduler (by the workflow) | `X-Jobs-Secret` header |
| Health checks | `https://<api-host>/health/live`, `/health/ready`, `/health/jobs` | uptime monitor | — |
| App links | `https://<web-host>/.well-known/apple-app-site-association`, `/.well-known/assetlinks.json` | served by Web | `404` until the variables are set |
| Sitemap | `https://<web-host>/sitemap.xml` | Google Search Console | — |

---

## 8. Go-live checklist

- [ ] Secrets `DATABASE_URL`, `DIRECT_DATABASE_URL`, `AUTH_SIGNING_KEY`, `SECRETS_ENCRYPTION_KEY` exist; runtime service account can read them.
- [ ] `GCP_PROJECT_ID`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `GCP_REGION` set; `production` environment has a required reviewer.
- [ ] `BOOTSTRAP_ADMIN_EMAIL` set and `BOOTSTRAP_ADMIN_PASSWORD` in Secret Manager; old GitHub secret deleted; admin login works.
- [ ] `JOBS_TRIGGER_SECRET` exists and IAM roles are granted **before** merging to `Production`.
- [ ] Migrations `0011`–`0027` rehearsed on a Neon branch; a backup branch taken just before the deploy.
- [ ] `BFF_CLIENT_IP_SECRET`, private bucket and `SITE_URL` set; API, Web and Mobile shipped together.
- [ ] Cleared duplicate phone numbers reviewed in `audit_log` after the deploy.
- [ ] Legal details supplied, lawyer review done, draft banner removed.
- [ ] Smoke test passed; Search Console has the sitemap.
- [ ] R2 secrets and bucket set; a photo upload succeeds in production.
- [ ] Email provider set; a registration code arrives.
- [ ] Google client IDs set in API, Web and Mobile; the button is visible and works.
- [ ] `PublicWeb__BaseUrl`, `SITE_URL`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEB_URL` point at production.
- [ ] `NEXT_PUBLIC_DEMO_MODE` is `false` (or unset) in the production build.
- [ ] CORS origins correct (from `SITE_URL`, or your own override).
- [ ] Manual-payment details entered in `/admin/payments`.
- [ ] The Cloud Scheduler job exists and its last attempt succeeded.
- [ ] Free-launch limits reviewed in `/admin/plans`; neighbourhood coordinates corrected in `/admin/geo`.
- [ ] New store build with the two production URLs set.
- [ ] Uptime check and alert configured; Neon backups confirmed.
- [ ] Meta Pixel and GA4 IDs set and dashboard options checked before the first paid campaign.
- [ ] Paymob test payment passes before online checkout is announced.
- [ ] WhatsApp template approved before the OTP flag is switched on.
