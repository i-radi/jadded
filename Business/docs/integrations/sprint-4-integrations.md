# Sprint 4 — External Integrations & Credentials Briefing

- **Sprint:** Sprint 4 (`STORY-013`, `STORY-014`, `STORY-015`, `STORY-016`)
- **Prepared by:** `integrations-engineer` (Stage 7)
- **Target Audience:** `@i-radi`
- **Security Rule:** This document contains **zero real secrets**. Store all keys in GitHub Secrets/Variables, Google Cloud Secret Manager, or Expo EAS Environment Variables.

---

## Executive Audit Summary (Codebase vs. CI/CD)

An audit of `.github/workflows/production-cd.yml`, `API/src/Jadded.Api/appsettings*.json`, `API/src/Jadded.Infrastructure/Files/R2FileStorage.cs`, `API/src/Jadded.BackgroundJobs/JobsOptions.cs`, `API/src/Jadded.BackgroundJobs/HangfireJobScheduler.cs`, `API/src/Jadded.Application/Features/Listings/SellerQuotaProvider.cs`, and `Mobile/app.config.js` confirms:

1. **Production defaults to R2 (`appsettings.Production.json`):** `FileStorage:Provider` is `"r2"`, and `R2FileStorage` throws `InvalidOperationException` at startup/resolution if `AccountId`, `Bucket`, `AccessKeyId`, or `SecretAccessKey` are empty. You **must** add the R2 variables/secrets before deploying Sprint 4 to Production.
2. **Hangfire Jobs disabled in CD (`production-cd.yml` line 165):** `API_ENV_VARS` currently sets `Jobs__Enabled=false`. To run `ListingExpirationJob` (`jadded-listing-expiration`, default `0 3 * * *` — daily every 24 hours) in Production, flip `Jobs__Enabled=true` (and ensure `min-instances >= 1` or use an external Cloud Scheduler trigger if scaling to zero).
3. **Mobile native rebuild required:** `Mobile/app.config.js` now includes `'expo-image-picker'`. An OTA update (`eas update`) cannot add native permissions (`NSPhotoLibraryUsageDescription` / `NSCameraUsageDescription` / Android media permissions) — a fresh EAS Build is required.

---

## 1. Cloudflare R2 Object Storage (`STORY-013` — Needed now for Production)

### 1.1 What & Why
- **Story:** `STORY-013` (R2 multi-photo upload, drag-reorder, primary cover & media pipeline for listings).
- **Environments:** Development (`local` provider — no R2 needed locally), Staging & Production (`r2` provider).

### 1.2 Accounts to Create
- **Console:** [Cloudflare Dashboard → R2](https://dash.cloudflare.com/)
- **Free Tier (Per Month):**
  - **10 GB** storage
  - **1,000,000** Class A operations (writes/lists: `PutObject`, `ListObjects`)
  - **10,000,000** Class B operations (reads: `GetObject`)
  - **$0 egress** (unlimited bandwidth / data transfer)
- **Paid Usage Beyond Free Tier:** ~$0.015/GB/month storage, ~$4.50/million Class A, ~$0.36/million Class B (still **$0 egress**).
- **Lead Time:** ~10 minutes (requires adding a payment method to activate R2 on a Cloudflare account, though usage within the free tier costs **$0**).

### 1.3 Exact Steps to Obtain Keys & Configure Public URL
Official docs: [Cloudflare R2 S3 API & Tokens](https://developers.cloudflare.com/r2/api/s3/tokens/) · [Cloudflare R2 Public Buckets & CORS](https://developers.cloudflare.com/r2/buckets/cors/) · [Cloudflare R2 Pricing](https://developers.cloudflare.com/r2/pricing/)

1. **Create Bucket:**
   - Open **Cloudflare Dashboard → Storage & databases → R2 → Overview → Create bucket**.
   - Name: `jadded-media-prod` (or `jadded-media-staging`). Choose **Automatic** or **EEUR** location (lowest latency to Egypt).
2. **Enable Public Read Access (Choose Option A or Option B):**
   - **Option A — `$0` Domainless Workaround (`r2.dev` subdomain, no custom domain needed):**
     - Open your bucket → **Settings → Public Access → R2.dev subdomain → Allow Access**.
     - Copy the generated `https://pub-<HASH>.r2.dev` URL as `FileStorage__PublicBaseUrl`.
     - *Note:* `r2.dev` is rate-limited for very high traffic and has no Cloudflare WAF/caching rules, making it ideal for initial launch/staging before purchasing a domain.
   - **Option B — Custom Domain (Recommended for Production once domain is ready, e.g. `media.gaddid.app`):**
     - Under **Settings → Public Access → Custom Domains → Connect Domain**, enter `media.gaddid.app` (must be on Cloudflare DNS).
     - Set `FileStorage__PublicBaseUrl=https://media.gaddid.app`.
3. **Configure Bucket CORS Policy (Required for Web browser uploads/display):**
   - Under **Bucket → Settings → CORS Policy → Add CORS policy**:
     ```json
     [
       {
         "AllowedOrigins": ["https://jadded.eg", "https://media.gaddid.app", "http://localhost:3000"],
         "AllowedMethods": ["GET", "PUT", "HEAD"],
         "AllowedHeaders": ["Content-Type", "Authorization"],
         "ExposeHeaders": ["ETag"],
         "MaxAgeSeconds": 3600
       }
     ]
     ```
   - *Gotcha:* If using a Custom Domain and you edit CORS later, run **Cache Purge** in Cloudflare so cached objects serve the updated `Access-Control-*` headers.
4. **Create S3 API Token:**
   - Go to **R2 → Overview → Manage R2 API Tokens → Create API token**.
   - **Permissions:** **Object Read & Write**, scoped to your bucket (`jadded-media-prod`).
   - Copy **Account ID** (from R2 Overview right sidebar), **Access Key ID**, and **Secret Access Key** (shown once).

### 1.4 Where Each Key Goes

| Variable Name | Value | Destination | Consumed By |
| :--- | :--- | :--- | :--- |
| `FileStorage__Provider` | `r2` | **Cloud Run Env** (`appsettings.Production.json` already sets `r2`) | `R2FileStorage` |
| `FileStorage__PublicBaseUrl` | `https://pub-<HASH>.r2.dev` or `https://media.gaddid.app` | **Cloud Run Env / Secret Manager** | `R2FileStorage` (returned image URLs) |
| `FileStorage__R2__AccountId` | Cloudflare Account ID | **Cloud Run Secret Manager** | `R2FileStorage` (`https://<AccountId>.r2.cloudflarestorage.com`) |
| `FileStorage__R2__Bucket` | `jadded-media-prod` | **Cloud Run Env / Secret Manager** | `R2FileStorage` |
| `FileStorage__R2__AccessKeyId` | R2 Access Key ID | **Cloud Run Secret Manager** | `R2FileStorage` |
| `FileStorage__R2__SecretAccessKey` | R2 Secret Access Key | **Cloud Run Secret Manager** | `R2FileStorage` |

> **CD Wiring:** Append `FileStorage__R2__AccountId=R2_ACCOUNT_ID:latest,FileStorage__R2__Bucket=R2_BUCKET:latest,FileStorage__R2__AccessKeyId=R2_ACCESS_KEY_ID:latest,FileStorage__R2__SecretAccessKey=R2_SECRET_ACCESS_KEY:latest,FileStorage__PublicBaseUrl=R2_PUBLIC_BASE_URL:latest` to your `CLOUDRUN_API_SECRETS` GitHub Variable (or configure on `jadded-api` in Cloud Run).

### 1.5 Smoke Test Checklist
- [ ] **Upload:** Create a draft listing on Web/Mobile and upload 2+ JPEG/PNG/WebP photos; verify `201` response and public URLs load in browser (`200 OK`).
- [ ] **Delete:** Remove a photo or delete the listing and verify the object is removed from the R2 bucket.
- [ ] **CORS:** Verify browser DevTools shows no CORS errors when rendering R2 images on Web.

### 1.6 Cost & Risk
- **Cost:** $0/month within free tier (10 GB storage, $0 egress).
- **Degradation if missing:** In Production (`FileStorage:Provider=r2`), missing any R2 credential throws `InvalidOperationException` when `R2FileStorage` is constructed, breaking all photo uploads.

---

## 2. Hangfire Background Jobs (`STORY-016` — `Jobs__Enabled`)

### 2.1 What & Why
- **Story:** `STORY-016` (My Listings, Repost & Automatic Expiration Job).
- **Purpose:** Registers `ListingExpirationJob` (`jadded-listing-expiration`) via `HangfireJobScheduler` to transition expired `Active` listings to `Expired` automatically.

### 2.2 Audit & Configuration
- `API/src/Jadded.BackgroundJobs/JobsOptions.cs` defines:
  - `Jobs__Enabled` (default `true` in C#, overridden to `false` in `appsettings.Production.json` and `.github/workflows/production-cd.yml` line 165).
  - `Jobs__ListingExpirationCron` (default `"0 3 * * *"` — daily every 24 hours at 03:00 UTC / 05:00 Cairo to minimize server resources).
- **When to enable (`Jobs__Enabled=true`):**
  - `.github/workflows/production-cd.yml` currently deploys `jadded-api` with `--min-instances=0` and `Jobs__Enabled=false`.
  - When ready for automatic daily listing expiration in Production, update `Jobs__Enabled=true` in `.github/workflows/production-cd.yml` (and optionally set `Jobs__ListingExpirationCron=0 3 * * *`).
  - **Scale-to-Zero Note:** With `--min-instances=0`, Hangfire only runs while a Cloud Run instance is warm. Either set `--min-instances=1` (adds ~$10–$15/mo on Cloud Run) or configure a free **Google Cloud Scheduler** job (3 free jobs/month per GCP billing account) to hit an authenticated health/keep-alive endpoint hourly so Hangfire executes reliably.

---

## 3. PostgreSQL / Neon Migration (`0007_listings_and_photos.sql`)

- **Migration:** `db/migrations/0007_listings_and_photos.sql` creates `listings`, `listing_photos`, and `listing_condition_cards` (plus indexes).
- **Verification:** `.github/workflows/production-cd.yml` already sets `Migrations__Enabled=true` and mounts `DIRECT_DATABASE_URL:latest` (unpooled Neon endpoint) used by `DatabaseMigrator`. No extra secrets or manual SQL steps are needed; `0007` applies automatically on first Production boot.

---

## 4. Optional `app_settings` Quota Override (`STORY-014`)

- `DefaultSellerQuotaProvider` (`API/src/Jadded.Application/Features/Listings/SellerQuotaProvider.cs`) reads two optional keys from the `app_settings` table before falling back to Starter defaults (`1` active listing, `30` days duration):
  - `Listings.DefaultMaxActive` (JSON number e.g. `10`, or `{"value": 10}`)
  - `Listings.DefaultDurationDays` (JSON number e.g. `30`, or `{"value": 30}`)
- **QA/Staging Tip:** Before Sprint 7 Subscriptions ship, QA/Staging admins can set `Listings.DefaultMaxActive` to `10` or `20` in `app_settings` so testers can create multiple active listings without hitting the 1-listing Starter cap.

---

## 5. Mobile Image Picker (`expo-image-picker` — EAS Native Rebuild)

- `Mobile/app.config.js` (line 27) now registers `'expo-image-picker'` in `expo.plugins`.
- **Action Required:** Because `expo-image-picker` injects native iOS (`Info.plist` photo/camera usage strings) and Android (`AndroidManifest.xml` media/camera permissions), you **cannot** ship this via OTA update (`eas update`). Trigger a new EAS native build via `.github/workflows/deploy-mobile-eas.yml` (`workflow_dispatch` with `preview` or `production`) or `eas build --platform all`.

---

## 6. Sprint Status Table (`Needed now | Needed next Sprint | Optional`)

| Integration / Account | Purpose | Sprint | Status |
| :--- | :--- | :--- | :--- |
| **Cloudflare R2 (`FileStorage__R2__*`)** | Listing multi-photo storage (`STORY-013`, `$0` egress) | Sprint 4 | **Needed now** |
| **Neon Postgres (`0007_listings_and_photos.sql`)** | Listings & photos schema (`Migrations__Enabled=true`) | Sprint 4 | **Needed now** *(auto-applied)* |
| **Expo EAS Native Rebuild (`expo-image-picker`)** | Native camera/photo permissions (`STORY-013`, `014`) | Sprint 4 | **Needed now** *(for mobile builds)* |
| **Hangfire (`Jobs__Enabled=true`)** | Hourly `ListingExpirationJob` (`STORY-016`) | Sprint 4 | **Optional now / Needed for Prod launch** |
| **`app_settings` Quota Override** | Raise `Listings.DefaultMaxActive` for QA/Staging | Sprint 4 | **Optional** |
| **OpenRouter AI (`Ai__OpenRouterApiKey`)** | Hybrid moderation evaluator (`STORY-017`) | Sprint 5 | **Needed next Sprint** |
| **Expo Push Notifications** | Moderation & buyer alerts | Sprint 5/6 | **Needed later** |
| **Paymob / Kashier** | Subscriptions & 7-day Boosts (`STORY-027`) | Sprint 7 | **Needed later (Sprint 7)** |
| **Meta WhatsApp Business API** | Feature-flagged WhatsApp OTP (`STORY-006`) | Sprint 7 | **Needed later (Sprint 7)** |
