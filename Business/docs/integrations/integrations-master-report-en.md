# Jadded (جَدِّد) — Integrations Master Report (EN)

- **Audit date:** 24 December 2026 — after Sprints 1–7.
- **Arabic twin:** [integrations-master-report-ar.md](./integrations-master-report-ar.md) (same sections, same numbering).
- **Scope:** `API/`, `db/`, `Web/`, `Mobile/`, `.github/workflows/`, `docker-compose.yml`, `Business/docs/integrations/sprint-2…7-integrations.md`.
- **Security rule:** this file contains **no secret values** — names only. Never paste a real key into git, a PR, an issue or this document.
- **How to read "Status":** it describes what the **code and the committed deployment config** do. Whether a value is already set in GitHub, Google Cloud, Expo or a provider dashboard **cannot be seen from the repository** — the "Verify" step of each section is how you confirm it.

- **Launch decisions (`@i-radi`, 24 Dec 2026) reflected below:** launch is **fully free with listing limits**, so no payment integration is needed to go live. When payments open there will be **one gateway only — Paymob first, Kashier only if Paymob cannot be obtained** — and every other payment adapter is removed (`STORY-069`, Sprint 12). Payment rows are therefore `P2 Growth`.
- **Companion documents:** [production go-live checklist (AR)](./production-go-live-checklist-ar.md) · [store publishing guide (AR)](./store-publishing-guide-ar.md) · [Sprints 8–12 stories](../04-jadded-sprints-8-12-roadmap-and-stories.md). This report will be revised again when Sprints 8 and 9 are delivered.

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
| 4 | **Bootstrap admin** | Not Configured | API / CI | none | `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_FULLNAME` | GitHub Secrets | **P0 Blocker** |
| 5 | **Google Cloud Run + Workload Identity** | Not Configured | CI/CD | Billed GCP project, WIF pool, deploy service account | `GCP_PROJECT_ID`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `GCP_REGION`, `CLOUDRUN_API_SERVICE`, `CLOUDRUN_WEB_SERVICE`, `CLOUDRUN_API_SECRETS`, `CLOUDRUN_API_ENV_VARS`, `API_BASE_URL` | GitHub Secrets / Variables | **P0 Blocker** |
| 6 | **GitHub Actions (CI + CD)** | Working | CI/CD | GitHub `production` environment with required reviewer | `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_DEMO_MODE` | GitHub Variables | P0 Blocker |
| 7 | **Cloudflare R2 storage** | Not Configured | API | Cloudflare account, R2 bucket, API token | `FileStorage__Provider`, `FileStorage__R2__AccountId`, `__Bucket`, `__AccessKeyId`, `__SecretAccessKey`, `FileStorage__PublicBaseUrl` | Secret Manager + `CLOUDRUN_API_ENV_VARS` | **P0 Blocker** |
| 8 | **AWS S3 storage (alternative)** | Not Configured | API | AWS account (only if you prefer S3) | `FileStorage__S3__Bucket`, `__Region`, `__AccessKeyId`, `__SecretAccessKey` | same as R2 | P2 Growth |
| 9 | **Local disk storage** | Working (dev only) | API | none | `FileStorage__Provider=local`, `FileStorage__LocalRoot` | local | — |
| 10 | **Email — Resend** | Not Configured | API | Resend account + verified sending domain | `Email__Provider=resend`, `Email__ResendApiKey`, `Email__From`, `Email__TeamInbox` | Secret Manager + `CLOUDRUN_API_ENV_VARS` | **P0 Blocker** |
| 11 | **Email — SMTP (alternative)** | Not Configured | API | any SMTP mailbox | `Email__Provider=smtp`, `Email__Smtp__Host`, `__Port`, `__Username`, `__Password`, `__EnableSsl` | same | P0 (one of 10/11) |
| 12 | **Google Sign-In** | Not Configured | API, Web, Mobile | Google Cloud OAuth clients (Web, Android, iOS) | API `OAuth__Google__ClientIds__0..n`; Web `NEXT_PUBLIC_GOOGLE_CLIENT_ID`; Mobile `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` | `CLOUDRUN_API_ENV_VARS`; GitHub Variable; EAS env | **P0 Blocker** |
| 13 | **Sign in with Apple** | Not Configured (iOS only; none on Web) | API, Mobile | Apple Developer Program | `OAuth__Apple__ClientIds__0` (= `com.jadded.app`) | `CLOUDRUN_API_ENV_VARS` | P1 Launch (required once iOS ships) |
| 14 | **Public URLs** | Not Configured | API, Web, Mobile | — (custom domain recommended) | `PublicWeb__BaseUrl`, `SITE_URL`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEB_URL` | `CLOUDRUN_API_ENV_VARS`; Cloud Run Web env (**not passed by the workflow today**); EAS env | **P0 Blocker** |
| 15 | **Manual payments (InstaPay / Vodafone Cash)** | Working — needs data entry | API, Web, Mobile | your own InstaPay address + wallet | `app_settings`: `Payment.InstaPayAddress`, `Payment.InstaPayBeneficiary`, `Payment.VodafoneCashNumber`, `Payment.ManualReviewSlaTextAr/En` | Admin Portal `/admin/payments` | P2 Growth (deferred — launch is free) |
| 16 | **Paymob (Egypt)** | Not Configured — never run against sandbox | API | Paymob merchant account | `PaymentProviders__PaymobEg__SecretKey`, `__PublicKey`, `__HmacSecret`, `__IntegrationId`, `__BaseUrl` | Secret Manager + `CLOUDRUN_API_ENV_VARS` | P2 Growth — **first choice** for the single gateway |
| 17 | **Kashier (Egypt)** | Not Configured | API | Kashier merchant account | `PaymentProviders__KashierEg__ApiKey`, `__SecretKey`, `__MerchantId`, `__Mode`, `__BaseUrl` | same | P2 Growth — **fallback only** if Paymob is unobtainable; otherwise removed |
| 18 | **Moyasar / Paymob KSA / payouts** | Stubbed (adapters unreachable) | API | — | — | — | Not needed |
| 19 | **Stub payment provider** | Working (dev only; blocked in Production) | API | none | `TestTools__Enabled`, `PaymentProviders__UseStubWhenUnconfigured`, `PaymentProviders__StubWebhookSecret` | local | — |
| 20 | **Expo Push (server)** | Partial | API | none (Expo push service) | `Push__ExpoUrl`, `Push__BatchSize` | defaults | P1 Launch |
| 21 | **Push on device (FCM / APNs)** | Not Configured | Mobile | Firebase project (Android), Apple Developer (iOS) | EAS file secret `GOOGLE_SERVICES_JSON`; FCM V1 key and APNs key in EAS credentials | EAS | P1 Launch |
| 22 | **Meta WhatsApp OTP** | Not Configured — feature flag off | API | Meta Business + WhatsApp Business Account + approved template | `Whatsapp__PhoneNumberId`, `Whatsapp__AccessToken`, `Whatsapp__OtpTemplateName`, `Whatsapp__OtpTemplateLanguage`, `Whatsapp__ApiVersion` | Secret Manager + `CLOUDRUN_API_ENV_VARS`; flag in Admin Portal | P1 Launch |
| 23 | **Background jobs (Hangfire)** | **Disabled in Production** | API / CI | none (or Cloud Scheduler) | `Jobs__Enabled` (hard-coded `false`), `Jobs__ListingExpirationCron`, `Jobs__SubscriptionLifecycleCron` | **workflow file change required** | **P0 Blocker** |
| 24 | **Expo EAS Build** | Partial | CI/CD, Mobile | Expo account (`radialprofs-team`), Play Console, Apple Developer | `EXPO_TOKEN`; EAS env (rows 12, 14, 21) | GitHub Secret; expo.dev | P1 Launch |
| 25 | **EAS Submit / OTA updates** | Missing | Mobile | — | — (`submit.production` is empty; `expo-updates` not installed) | — | P2 Growth |
| 26 | **Deep links** | Partial (custom scheme `jadded://` only) | Mobile, Web | custom domain | — (no `associatedDomains` / `intentFilters`, no AASA / assetlinks) | — | P1 Launch |
| 27 | **Analytics (GA4 / Meta Pixel / Clarity)** | Missing | Web, Mobile | GA4 property, Meta Pixel, Clarity project | proposed: `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `NEXT_PUBLIC_CLARITY_PROJECT_ID` | GitHub Variables (build-time) | **P0 for paid ads** |
| 28 | **Error tracking (Sentry)** | Missing | API, Web, Mobile | Sentry org + 3 projects | proposed: `Sentry__Dsn`, `NEXT_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN` | Secret Manager / GitHub / EAS | P1 Launch |
| 29 | **Logging / health** | Partial | API | Cloud Logging (automatic) | `/health/live`, `/health/ready`, `/health/jobs` | — | P1 Launch |
| 30 | **Uptime monitoring** | Missing | DevOps | GCP Uptime Checks or UptimeRobot | — | provider dashboard | P1 Launch |
| 31 | **Database backups** | Not Configured (relies on Neon plan) | DevOps | Neon | — | Neon console | P1 Launch |
| 32 | **Rate limiting / cache** | Partial (in-memory, per instance) | API | Redis only if scaling past 1–2 instances | `RateLimit__PermitsPerMinute`, `__AuthPermitsPerMinute`, `__ContactRevealPermitsPerHour` | `CLOUDRUN_API_ENV_VARS` | P2 Growth |
| 33 | **CORS** | Partial (empty list = any origin) | API | — | `Cors__AllowedOrigins__0..n` | `CLOUDRUN_API_ENV_VARS` | P1 Launch |
| 34 | **Bot protection (reCAPTCHA / Turnstile)** | Missing | Web, API | Cloudflare Turnstile | proposed: `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `Turnstile__SecretKey` | — | P2 Growth |
| 35 | **Maps / device geolocation** | Missing (by design: seeded district coordinates) | — | — | — | — | P2 Growth |
| 36 | **Custom domain / CDN** | Missing | DevOps | domain registrar + Cloudflare DNS | — | Cloud Run domain mapping | P1 Launch |
| 37 | **OpenRouter AI** | Stubbed for the product (client exists, nothing calls it) | API | OpenRouter account (Phase 2 only) | `Ai__OpenRouterApiKey`, `Ai__DefaultModel`, `Ai__VisionModel`, `Ai__BaseUrl` | Secret Manager | P2 Growth |
| 38 | **Frankfurter FX** | Stubbed for the product (client exists, nothing calls it) | API | none | `ExchangeRates__BaseUrl` | — | Not needed (EGP only) |
| 39 | **Twilio SMS** | Stubbed for the product (verifier registered, nothing calls it) | API | — | `Sms__TwilioAccountSid`, `__TwilioAuthToken`, `__TwilioVerifyServiceSid` | — | Not needed (BRD: no SMS OTP) |
| 40 | **Firebase (`.firebaserc`)** | Leftover — no Firebase SDK in the repo | — | — | — | — | Clean-up |
| 41 | **Play Console / App Store Connect** | Missing (no store listing assets or submit config) | Mobile | Google Play developer account ($25), Apple Developer ($99/yr) | — | store consoles | P1 Launch |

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
- CI (3 test jobs) and CD (Cloud Run API + Web, Workload Identity, manual approval gate).

### 2.2 Mocked / stubbed / dormant
| Item | Reality | File |
| :--- | :--- | :--- |
| "Listing approved" and "listing expired" notifications | **Log line only** — no email, no push | `API/src/Jadded.Application/Features/Listings/ListingNotificationDispatcher.cs` (`LoggingListingNotificationDispatcher`) |
| Stub payment provider | Usable only when `TestTools:Enabled=true`; startup validation forbids that in Production | `API/src/Jadded.Infrastructure/Payments/StubPaymentProviderAdapter.cs` |
| `Email:Provider=log` | Development only; any unknown provider value silently drops mail (`NoOpEmailSender`) | `API/src/Jadded.Infrastructure/Email/EmailSenders.cs` |
| WhatsApp OTP in Development | Logs the code instead of sending | `API/src/Jadded.Application/Features/Auth/WhatsappOtpService.cs` |
| Web demo mode | `NEXT_PUBLIC_DEMO_MODE=true` returns in-memory data, accepts **any** login and gives `admin@jadded.eg` the Admin role | `Web/src/app/api/auth/[action]/route.ts` |
| OpenRouter, Frankfurter, Twilio, Moyasar, Paymob KSA, payouts, PDF renderer, Excel exporter | Clients exist; **no feature calls them** | `API/src/Jadded.Infrastructure/` |
| Password-reset email template | Template exists; **there is no forgot/reset endpoint or screen** | `API/src/Jadded.Infrastructure/Email/EmailTemplates.cs` |

### 2.3 Should be added (not in the repo)
Analytics (GA4, Meta Pixel, Clarity) · error tracking · uptime checks · a way to run scheduled jobs on Cloud Run · universal links / app links · custom domain · bot protection · EAS Submit and OTA updates · push for listing events · in-app notification inbox · invoices/receipts.

### 2.4 Defects found while auditing the integrations
1. **`Jobs__Enabled=false` is hard-coded** in `.github/workflows/production-cd.yml` (line 166) and Cloud Run uses `--min-instances=0`. Listing expiry, subscription expiry and 3-day reminders never run. Because expired listings keep the `Approved` status, they keep consuming the seller's quota and there is no renew endpoint.
2. **`SITE_URL` is not passed to the Web service** by the workflow, so share/OpenGraph URLs fall back to the forwarded host.
3. **`BootstrapAdmin__Password` is deployed as a plain environment variable** (`--set-env-vars`), visible to anyone who can view the Cloud Run revision. It should be a Secret Manager secret.
4. **Setting `CLOUDRUN_API_SECRETS` replaces the whole default list.** If you add R2 or email secrets and forget to repeat the four defaults, the API loses its database and signing key.
5. **Paymob is "configured" as soon as `SecretKey` + `BaseUrl` exist.** A missing `PublicKey` yields a null checkout URL; a missing `HmacSecret` makes every webhook return `401`.
6. **R2 fails on first upload, not at boot.** A deploy with missing R2 values looks healthy until the first seller uploads a photo.
7. **Production defaults to `Email:Provider=smtp` with an empty host.** Registration OTP emails throw until email is configured, so nobody can finish an email/password signup.
8. **Mobile production builds fall back to `http://localhost:5000`** unless `EXPO_PUBLIC_API_URL` is defined on expo.dev; `eas.json` has no `env` block and the workflow sets none.
9. **Payment-proof screenshots are served anonymously** (`GET /api/subscriptions/manual-proof/screenshot/{owner}/{file}`), protected only by an unguessable name.
10. **Default region is `us-east1`** — far from Egypt. `europe-west1` or `me-central1` would cut latency.
11. **Env example files are stale:** `Web/.env*.example` omit `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `SITE_URL`, `AUTH_OAUTH_GOOGLE_PATH`, `AUTH_EMAIL_OTP_VERIFY_PATH`, `AUTH_EMAIL_OTP_RESEND_PATH`, `AUTH_LOGOUT_PATH`; `Mobile/.env.example` omits the three Google variables.
12. **Docs vs code:** `sprint-3` names `GET /api/geo/governorates` (real: `/api/geo/catalog`, `/api/geo/active`); `sprint-4` uses the domain `media.gaddid.app` and says R2 fails "at startup"; `sprint-2/3` list OpenRouter as needed in Sprint 5 (unused).

---

## 3. Where each kind of value goes

| Destination | How | Used for |
| :--- | :--- | :--- |
| **Local `.env` / user-secrets** | `Web/.env.local`, `Mobile/.env`, `API/src/Jadded.Api/appsettings.Development.json` or `dotnet user-secrets` | Development only |
| **Google Secret Manager** | Create the secret, then reference it through the GitHub Variable `CLOUDRUN_API_SECRETS` | Every API secret |
| **Cloud Run env (non-secret)** | GitHub Variable `CLOUDRUN_API_ENV_VARS` | Non-secret API settings |
| **GitHub Secrets** | Repo → Settings → Secrets and variables → Actions → Secrets | Deploy identity, bootstrap admin, `EXPO_TOKEN` |
| **GitHub Variables** | Same page → Variables | Service names, region, build-time Web variables |
| **EAS** | expo.dev → project → Environment variables / Credentials | Everything the mobile app needs at build time |
| **Admin Portal** | `/admin/payments`, `/admin/plans` | Manual-payment receiver details, feature flags |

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
4. Deploy. Migrations `0001`–`0012` run automatically at API start.
5. **Verify:** `GET https://<api-host>/health/ready` returns healthy; in the Neon SQL editor, `select count(*) from schema_migrations;` shows the applied files. Migrations `0011` and `0012` were written without being run against a real PostgreSQL — read the first deployment's startup log.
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
1. Add GitHub secrets `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` (long, unique), `BOOTSTRAP_ADMIN_FULLNAME`.
2. **Verify:** sign in at `https://<web-host>/login` and open `/admin`.
3. Planned fix (`STORY-054`, Sprint 8): move the password to Secret Manager.

### 4.5 Cloudflare R2
1. <https://dash.cloudflare.com> → R2 → create bucket (for example `jadded-media`).
2. R2 → Manage API Tokens → create a token with **Object Read & Write** limited to that bucket. Note the Account ID, Access Key ID and Secret Access Key.
3. Create secrets `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and append them to `CLOUDRUN_API_SECRETS` as shown in section 3.
4. Add `FileStorage__R2__Bucket=<bucket>` to `CLOUDRUN_API_ENV_VARS`. `FileStorage__Provider` is already `r2` in Production.
5. Optional: connect a custom domain to the bucket and set `FileStorage__PublicBaseUrl`. **Do not** do this until payment-proof screenshots are moved to a private path (defect 9).
6. **Verify:** create a listing with three photos on the production web app; the photos display on the listing page and objects appear in the bucket.

### 4.6 Email (Resend recommended)
1. <https://resend.com/domains> → add and verify your sending domain (SPF + DKIM DNS records). Without a domain you can only send to your own address.
2. <https://resend.com/api-keys> → create a key with sending access.
3. Create secret `RESEND_API_KEY`; append `Email__ResendApiKey=RESEND_API_KEY:latest` to `CLOUDRUN_API_SECRETS`.
4. Add to `CLOUDRUN_API_ENV_VARS`: `Email__Provider=resend`, `Email__From=<name> <no-reply@your-domain>`, `Email__TeamInbox=<your inbox>`.
5. SMTP alternative: `Email__Provider=smtp`, `Email__Smtp__Host`, `Email__Smtp__Port`, `Email__Smtp__Username`, `Email__Smtp__EnableSsl`, and the secret `Email__Smtp__Password`.
6. **Verify:** register a new email/password account; the 6-digit code arrives within a minute and is not in spam.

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
3. Set `SITE_URL=https://<web-host>` on the Web Cloud Run service. The workflow does not pass it yet; until that is fixed (Sprint 8) set it once in the Cloud Run console and re-check after each deploy.
4. Set EAS env `EXPO_PUBLIC_API_URL=https://<api-host>` and `EXPO_PUBLIC_WEB_URL=https://<web-host>`.
5. **Verify:** share a listing to WhatsApp — the preview shows the photo, title and price and the link opens the production site.

### 4.9 Manual payments
> **Deferred.** Launch is free and paid plans are hidden behind a feature flag (`STORY-055`), so this step is not required to go live. Keep it for the day payments open.

1. Sign in as admin → `/admin/payments` → fill the InstaPay address, beneficiary name, Vodafone Cash number and the review-time text.
2. **Verify:** as a seller, open `/pricing`, choose a plan, submit a transfer reference and screenshot, approve it as admin; the quota changes immediately.

### 4.10 Background jobs (needs a code/workflow change — Sprint 8)
There is no setting you can change safely today: the workflow hard-codes `Jobs__Enabled=false`, and with `--min-instances=0` an in-process scheduler would sleep with the container. Options to approve:
- **A (recommended, ≈ $0):** add an authenticated HTTP endpoint that runs the due jobs, and call it daily from Cloud Scheduler (<https://console.cloud.google.com/cloudscheduler>).
- **B:** `Jobs__Enabled=true` with `--min-instances=1` (an always-on instance with a monthly cost).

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
5. **Verify:** sign in on a real device, allow notifications → a row appears in `device_push_tokens`; approve a manual payment proof for that user → a push arrives. Today push is sent **only** for subscription events.

### 5.4 Sign in with Apple
1. <https://developer.apple.com/account/resources/identifiers/list> → App ID `com.jadded.app` → enable **Sign in with Apple**.
2. Env: `OAuth__Apple__ClientIds__0=com.jadded.app`. No `.p8` key is needed (ID-token verification only).
3. **Verify:** sign in on a TestFlight build. There is no Apple button on the web.

### 5.5 Expo EAS and the stores
1. <https://expo.dev> → project `jadded` (owner `radialprofs-team`). Create an access token and store it as GitHub secret `EXPO_TOKEN`.
2. Define every `EXPO_PUBLIC_*` variable for the `production` environment on expo.dev (rows 12 and 14).
3. Trigger `deploy-mobile-eas.yml` manually or push a `mobile-v*` tag. The free tier allows roughly 15 Android + 15 iOS builds a month.
4. Google Play (<https://play.google.com/console>): a new personal account must run a closed test with 12 testers for 14 days before production access. You also need a hosted privacy-policy URL, the account-deletion URL (`https://<web-host>/delete-account`) and the Data Safety form.
5. App Store (<https://appstoreconnect.apple.com>): digital subscriptions and boosts sold through an external browser or manual transfer conflict with App Review guideline 3.1.1 — decide before submitting (hide purchasing on iOS, or add in-app purchase).
6. **Verify:** the installed production build reaches the production API (not `localhost`) and shows the Google button.

### 5.6 Observability
1. **Uptime:** <https://console.cloud.google.com/monitoring/uptime> → HTTPS checks on `https://<api-host>/health/ready` and `https://<web-host>/`, with an email alert.
2. **Error tracking (needs Sprint 9 development):** create a Sentry organisation at <https://sentry.io> with three projects (.NET, Next.js, React Native) and keep the DSNs ready.
3. **Logs:** API logs are JSON on stdout and appear in Cloud Logging automatically; server errors are also stored in the `error_logs` table for 7 days.

### 5.7 CORS
Add `Cors__AllowedOrigins__0=https://<web-host>` to `CLOUDRUN_API_ENV_VARS`. The web app calls the API through its own server (BFF) and the mobile app is native, so nothing legitimate needs a wildcard.

---

## 6. Step-by-step setup — to be built, then configured

### 6.1 Analytics for paid campaigns (P0 before spending on ads — Sprint 8)
1. GA4: <https://analytics.google.com> → create a property and a Web data stream → copy the Measurement ID (`G-…`).
2. Meta Pixel: <https://business.facebook.com/events_manager> → Connect data sources → Web → copy the Pixel ID. Verify the domain under Business settings → Brand safety → Domains (impossible on a shared `*.run.app` host; needs a custom domain).
3. Clarity: <https://clarity.microsoft.com> → new project → copy the project ID.
4. After the Sprint 8 story lands, set GitHub Variables `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `NEXT_PUBLIC_CLARITY_PROJECT_ID` (proposed names).
5. **Verify:** Meta Pixel Helper shows `PageView` and `CompleteRegistration`; GA4 Realtime shows your visit.

### 6.2 Universal links / app links (Sprint 9)
Requires a custom domain, `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` on the web host, `ios.associatedDomains` and `android.intentFilters` in `Mobile/app.config.js`, and a new build.

### 6.3 Listing notifications and inbox (Sprint 8 / 10)
Replace the log-only dispatcher with email + push for approved / rejected / expiring / expired, store the user's language, and add an in-app inbox.

### 6.4 Bot protection (P2)
Cloudflare Turnstile (<https://dash.cloudflare.com> → Turnstile) on registration, login and the waitlist form.

### 6.5 Redis (P2)
Only when you run more than two instances: rate limits and the ban/session cache are per instance today.

### 6.6 Custom domain (recommended before paid ads)
1. Buy the domain; put DNS on Cloudflare.
2. Cloud Run → Manage custom domains → map `<domain>` to `jadded-web` and `api.<domain>` to `jadded-api` (domain mapping is not available in every region — check before choosing the region; otherwise use a load balancer or Firebase Hosting rewrite).
3. Update `PublicWeb__BaseUrl`, `SITE_URL`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEB_URL`, `Cors__AllowedOrigins__0`, the Google OAuth JavaScript origin, the Paymob callback, the Resend sending domain and the Meta domain verification.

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
| Health checks | `https://<api-host>/health/live`, `/health/ready`, `/health/jobs` | uptime monitor | — |

---

## 8. Go-live checklist

- [ ] Secrets `DATABASE_URL`, `DIRECT_DATABASE_URL`, `AUTH_SIGNING_KEY`, `SECRETS_ENCRYPTION_KEY` exist; runtime service account can read them.
- [ ] `GCP_PROJECT_ID`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `GCP_REGION` set; `production` environment has a required reviewer.
- [ ] `BOOTSTRAP_ADMIN_*` set; admin login works.
- [ ] R2 secrets and bucket set; a photo upload succeeds in production.
- [ ] Email provider set; a registration code arrives.
- [ ] Google client IDs set in API, Web and Mobile; the button is visible and works.
- [ ] `PublicWeb__BaseUrl`, `SITE_URL`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEB_URL` point at production.
- [ ] `NEXT_PUBLIC_DEMO_MODE` is `false` (or unset) in the production build.
- [ ] `Cors__AllowedOrigins__0` set.
- [ ] Manual-payment details entered in `/admin/payments`.
- [ ] Scheduled jobs run in production (Sprint 8).
- [ ] Uptime check and alert configured; Neon backups confirmed.
- [ ] Meta Pixel and GA4 live before the first paid campaign (Sprint 8).
- [ ] Paymob test payment passes before online checkout is announced.
- [ ] WhatsApp template approved before the OTP flag is switched on.
