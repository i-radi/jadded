# Sprint 2 — External Integrations & Credentials Briefing

- **Sprint:** Sprint 2 (`STORY-031`, `STORY-032`, `STORY-033`, `STORY-034`, `STORY-007`)
- **Prepared by:** `integrations-engineer` (Stage 7)
- **Target Audience:** `@i-radi`
- **Security Rule:** This document contains **zero real secrets**. Store all keys in GitHub Secrets/Variables, Google Cloud Secret Manager, or Expo EAS Environment Variables.

---

## Executive Audit Summary (Codebase vs. CI/CD)

An audit of `.github/workflows/production-cd.yml`, `API/src/Jadded.Api/appsettings*.json`, `API/src/Jadded.Application/Notifications/EmailContracts.cs`, `API/src/Jadded.Infrastructure/Email/EmailOptionsConfiguration.cs`, `API/src/Jadded.Infrastructure/Auth/ExternalIdentityVerifier.cs`, `API/src/Jadded.Persistence/Security/BootstrapAdminHostedService.cs`, `Web/src/config/env.ts`, and `Mobile/app.config.js` confirmed the exact variable names and two deployment wiring notes:

1. **Email config key naming:** `EmailOptions` uses `Email__From` (a single `"Display Name <email@domain>"` string) and `Email__ResendApiKey` (or fallback `RESEND_API_KEY`). There is no `Email__FromAddress`, `Email__FromName`, or `Email__Resend__ApiKey`. Also, `API/src/Jadded.Api/appsettings.Production.json` defaults `Email:Provider` to `"smtp"`, and `StartupOptionsValidation` blocks `"log"` in Production—so set `Email__Provider=resend` explicitly if using Resend.
2. **Cloud Run `API_SECRETS` wiring:** `.github/workflows/production-cd.yml` currently defaults `CLOUDRUN_API_SECRETS` to `DATABASE_URL`, `DIRECT_DATABASE_URL`, `AUTH_SIGNING_KEY`, and `SECRETS_ENCRYPTION_KEY`. To inject Sprint 2 OAuth Client IDs and Email credentials automatically on deploy, append them to the GitHub Variable `CLOUDRUN_API_SECRETS` (mapping Cloud Run Secret Manager secrets) or set them on the `jadded-api` Cloud Run service.

---

## 1. Google OAuth 2.0 (Web, Android, iOS — `com.jadded.app`)

### 1.1 What & Why
- **Stories:** `STORY-031` (API JWKS verification), `STORY-032` (Web GIS button + BFF), `STORY-033` (Mobile native Google Sign-In).
- **Environments:** Development, Staging, Production across **API**, **Web**, and **Mobile**.

### 1.2 Accounts to Create
- **Console:** [Google Cloud Console](https://console.cloud.google.com/) (same GCP project used for Cloud Run, or a dedicated Auth project).
- **Pricing:** Free (no per-MAU fee for Google Sign-In OAuth 2.0 client IDs).
- **Lead Time:** Immediate for **Testing** mode (up to 100 test users); **1–3 business days** if OAuth consent screen verification is required for external public launch (basic `email`/`profile`/`openid` scopes usually auto-verify or require minimal domain verification).

### 1.3 Exact Steps to Obtain Keys
Official docs: [Google Auth Platform — Manage OAuth Clients](https://support.google.com/cloud/answer/6158849) · [Google Identity Services Web Setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) · [`@react-native-google-signin/google-signin` Expo Setup](https://react-native-google-signin.github.io/docs/setting-up/expo)

1. **Configure OAuth Consent Screen:**
   - Open **APIs & Services → OAuth consent screen**.
   - Select **External**, fill in App Name (`Jadded`), User Support Email, and Developer Contact Email.
   - Add scopes: `openid`, `email`, `profile`.
   - Add your test user emails while in Testing mode, then publish to Production when ready.
2. **Create Web Application Client ID:**
   - Go to **APIs & Services → Credentials → + CREATE CREDENTIALS → OAuth client ID**.
   - **Application type:** `Web application`, **Name:** `Jadded Web`.
   - **Authorized JavaScript origins:** `http://localhost:3000` (dev) and your production Web URL (e.g., `https://jadded.eg` / Cloud Run `jadded-web` URL).
   - **Authorized redirect URIs:** Not required for GIS One-Tap/ID-token popup mode, or add your callback URL if used.
   - Copy the **Client ID** (`<WEB_ID>.apps.googleusercontent.com`).
3. **Create Android Client ID(s):**
   - Click **+ CREATE CREDENTIALS → OAuth client ID → Android**.
   - **Package name:** `com.jadded.app` (matches `Mobile/app.config.js` → `expo.android.package`).
   - **SHA-1 certificate fingerprint:**
     - **Local Debug Keystore:**
       ```bash
       keytool -exportcert -alias androiddebugkey -keystore ~/.android/debug.keystore -list -v
       ```
     - **EAS Release Keystore:**
       ```bash
       eas credentials -p android
       ```
       Select `production` (or `preview`) → inspect the Keystore **SHA-1 fingerprint** (and if using Google Play App Signing, also create an Android Client ID with the **App signing key certificate** SHA-1 from **Google Play Console → Release → Setup → App integrity**).
   - Copy the **Client ID** (`<ANDROID_ID>.apps.googleusercontent.com`).
4. **Create iOS Client ID:**
   - Click **+ CREATE CREDENTIALS → OAuth client ID → iOS**.
   - **Bundle ID:** `com.jadded.app` (matches `Mobile/app.config.js` → `expo.ios.bundleIdentifier`).
   - *(Optional)* Enter Apple Team ID and App Store ID once available.
   - Copy the **Client ID** (`<IOS_ID>.apps.googleusercontent.com`) and the **iOS URL scheme** (reversed client ID: `com.googleusercontent.apps.<IOS_ID>`).

### 1.4 Where Each Key Goes

| Variable Name | Value | Destination | Consumed By |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Web Client ID | **GitHub Variable** (`vars`) | `.github/workflows/production-cd.yml` (`web` & `deploy-web` build), `Web/src/config/env.ts` |
| `OAuth__Google__ClientIds__0` | Web Client ID | **Cloud Run Secret Manager / Env** | `ExternalIdentityVerifier.cs` (API `aud` allowlist) |
| `OAuth__Google__ClientIds__1` | Android Client ID | **Cloud Run Secret Manager / Env** | `ExternalIdentityVerifier.cs` (API `aud` allowlist) |
| `OAuth__Google__ClientIds__2` | iOS Client ID | **Cloud Run Secret Manager / Env** | `ExternalIdentityVerifier.cs` (API `aud` allowlist) |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Web Client ID | **Expo EAS Env** (`eas env:set`) | `Mobile/components/auth/SocialAuthButtons.tsx` |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | iOS Client ID | **Expo EAS Env** (`eas env:set`) | `Mobile/components/auth/SocialAuthButtons.tsx` |
| `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` | `com.googleusercontent.apps.<IOS_ID>` | **Expo EAS Env** (`eas env:set`) | `Mobile/app.config.js` (`@react-native-google-signin/google-signin` plugin) |

> **Note:** Set EAS variables with `eas env:set --name <NAME> --value <VAL> --environment production --visibility plaintext` (repeat for `preview`/`development`). They are public client identifiers, not server secrets.

### 1.5 Smoke Test Checklist
- [ ] **Web:** Visit `/login` — Google Sign-In button renders; clicking it opens Google popup and `POST /api/auth/oauth/google` sets HttpOnly session cookies.
- [ ] **Mobile (Dev/Preview EAS build — not Expo Go):** Tap **Continue with Google** on Android & iOS; `idToken` is exchanged via `POST /api/auth/oauth/google` and routes to `/(auth)/complete-profile` (if phone missing) or `/(tabs)`.
- [ ] **API:** Verify `OAuth:Google:ClientIds` contains all 3 IDs; an invalid/foreign `idToken` returns `401 OAUTH_TOKEN_INVALID`.

### 1.6 Cost & Risk
- **Cost:** $0/month.
- **Degradation if missing:** Web hides the GIS button when `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is unset; Mobile hides the Google button when `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` is empty; API returns `OAUTH_PROVIDER_UNCONFIGURED` if `OAuth:Google:ClientIds` is empty.

---

## 2. Sign in with Apple (`com.jadded.app`)

### 2.1 What & Why
- **Stories:** `STORY-031` (API Apple JWKS verification), `STORY-033` (Mobile iOS Sign in with Apple — required by Apple App Store Guideline 4.8 whenever third-party social login is offered).
- **Environments:** Staging & Production (iOS native builds; local iOS simulator/device testing).

### 2.2 Accounts to Create
- **Console:** [Apple Developer Portal](https://developer.apple.com/account/)
- **Pricing:** **$99 USD / year** for Apple Developer Program (Sign in with Apple itself has $0 usage fee).
- **Lead Time:** **1–5 business days** for Apple Developer Program enrollment & identity/DUNS verification if not already active.

### 2.3 Exact Steps to Obtain Keys
Official docs: [Configuring Sign in with Apple Support](https://developer.apple.com/documentation/accountorganization/configuring-sign-in-with-apple-support) · [Sign in with Apple REST API](https://developer.apple.com/documentation/sign_in_with_apple/sign_in_with_apple_rest_api)

1. Sign in to **Apple Developer Portal → Certificates, Identifiers & Profiles → Identifiers**.
2. Register (or edit) App ID **`com.jadded.app`** (matches `Mobile/app.config.js` → `expo.ios.bundleIdentifier` and `usesAppleSignIn: true`).
3. Under **Capabilities**, check **Sign in with Apple** (choose *Enable as a primary App ID*) and click **Save**.
4. *(Optional — only if adding Apple Sign-In on Web/Android later)* Create a **Services ID** (e.g., `com.jadded.web`), enable **Sign in with Apple**, and link it to primary App ID `com.jadded.app`.
5. No private `.p8` key is needed for native iOS ID-token verification because the API verifies the Apple `identityToken` JWT directly against Apple's public JWKS (`https://appleid.apple.com/auth/keys`).

### 2.4 Where Each Key Goes

| Variable Name | Value | Destination | Consumed By |
| :--- | :--- | :--- | :--- |
| `OAuth__Apple__ClientIds__0` | `com.jadded.app` | **Cloud Run Secret Manager / Env** | `ExternalIdentityVerifier.cs` (API `aud` allowlist) |
| `OAuth__Apple__ClientIds__1` | *(Optional)* Services ID | **Cloud Run Secret Manager / Env** | `ExternalIdentityVerifier.cs` (if web/Android Apple Sign-In is added later) |

### 2.5 Smoke Test Checklist
- [ ] **iOS Build:** Run an EAS iOS `preview` or `development` build (`eas build --platform ios --profile preview`); confirm the black Apple Sign-In button renders above Google Sign-In.
- [ ] **Auth Flow:** Sign in with an Apple ID (including "Hide My Email" relay); verify API accepts `identityToken` with `aud = com.jadded.app` and creates/links the user.

### 2.6 Cost & Risk
- **Cost:** $99/year Apple Developer membership (already required for App Store distribution).
- **Degradation if missing:** Mobile hides the Apple button if `AppleAuthentication.isAvailableAsync()` is false (Android/unsupported); API returns `OAUTH_PROVIDER_UNCONFIGURED` if `OAuth:Apple:ClientIds` is empty. **App Store Risk:** Submitting iOS with Google Sign-In enabled without Sign in with Apple will be rejected under Guideline 4.8.

---

## 3. Email OTP & Ban Notification Email (Dual Email: Resend / SMTP)

### 3.1 What & Why
- **Stories:** `STORY-034` (always-on 6-digit Email OTP verification on email/password registration & resend), `STORY-007` (ban notification email to suspended/banned users).
- **Environments:** Development (`log` provider), Staging & Production (`resend` recommended, or `smtp`).

### 3.2 Accounts to Create
- **Recommended Vendor:** [Resend](https://resend.com/) (Dashboard: [https://resend.com/api-keys](https://resend.com/api-keys))
- **Free Tier:** **3,000 emails/month**, **100 emails/day** hard cap, up to 3 verified domains, 10 req/sec.
- **Paid Tier:** Pro starts at **$20/month** for 50,000 emails/month (removes the 100/day cap).
- **Lead Time:** **5–15 minutes** (account creation + DNS verification for SPF/DKIM/DMARC records on your sending domain).

### 3.3 Exact Steps to Obtain Keys
Official docs: [Resend Create API Keys](https://resend.com/docs/dashboard/api-keys/create-api-keys) · [Resend Domains](https://resend.com/docs/dashboard/domains/introduction) · [Resend Quotas & Limits](https://resend.com/docs/knowledge-base/what-are-resend-account-quotas-and-limits)

1. Sign up at [resend.com](https://resend.com/) and open **Domains → Add Domain** (e.g., `mail.jadded.eg` or `jadded.eg`).
2. Add the displayed **MX**, **TXT (SPF)**, and **CNAME/TXT (DKIM/DMARC)** records in your DNS provider (e.g., Cloudflare) and click **Verify DNS**.
3. Open **API Keys → Create API Key**, name it `jadded-api-production`, select **Sending access** scoped to your verified domain, and copy the key (`re_...`, shown once).
4. *(Alternative — SMTP)* If using an SMTP relay instead of Resend, obtain your SMTP host, port (`587`), username, and app password/API key.

### 3.4 Where Each Key Goes

| Variable Name | Value | Destination | Consumed By |
| :--- | :--- | :--- | :--- |
| `Email__Provider` | `resend` (or `smtp`) | **Cloud Run Env / Secret Manager** | `EmailSenders.cs` (`appsettings.Production.json` defaults to `smtp`) |
| `Email__From` | `Jadded <no-reply@jadded.eg>` | **Cloud Run Env / Secret Manager** | `EmailOptions.From` |
| `Email__ResendApiKey` *(or `RESEND_API_KEY`)* | `re_...` | **Cloud Run Secret Manager** | `EmailOptionsConfiguration.cs` + `ResendEmailSender` |
| `Email__Smtp__Host` | *(only if `smtp`)* | **Cloud Run Env** | `SmtpEmailSender` |
| `Email__Smtp__Port` | `587` *(only if `smtp`)* | **Cloud Run Env** | `SmtpEmailSender` |
| `Email__Smtp__Username` | *(only if `smtp`)* | **Cloud Run Secret Manager** | `SmtpEmailSender` |
| `Email__Smtp__Password` *(or `SMTP_PASSWORD`)* | *(only if `smtp`)* | **Cloud Run Secret Manager** | `EmailOptionsConfiguration.cs` + `SmtpEmailSender` |

### 3.5 Smoke Test Checklist
- [ ] **Local Dev:** With `Email:Provider = "log"`, register a new email/password user and confirm the 6-digit OTP appears in API console logs; verify via `POST /api/auth/email-otp/verify`.
- [ ] **Production/Staging:** With `Email__Provider=resend` and a verified domain, register with a real inbox, confirm OTP email arrives within seconds, and test `STORY-007` ban notification email delivery.
- [ ] **Startup Guardrail:** Confirm `Email:Provider=log` is rejected in `Production` (`StartupOptionsValidation`).

### 3.6 Cost & Risk
- **Cost:** $0/month at launch (Free tier covers up to 100 OTPs/day, 3,000/month); $20/month Pro once daily registrations + ban/transactional emails approach 100/day.
- **Degradation if missing:** In Production, missing `Email__ResendApiKey` (with `Provider=resend`) or missing `Email__Smtp__Host` (with `Provider=smtp`) throws `InvalidOperationException` when sending OTPs, blocking email/password registration and ban notifications.

---

## 4. Bootstrap Super Admin (`STORY-007`)

### 4.1 What & Why
- **Story:** `STORY-007` (Admin user suspension, ban & role governance).
- **Purpose:** Idempotently seeds (or promotes/reactivates) the initial `Admin` user at API startup without exposing a public admin-registration endpoint.
- **Environments:** Development (`appsettings.Development.json` already has a local dev admin), Staging, Production.

### 4.2 Accounts to Create
- No external vendor account required—uses an internal Jadded operator email and a strong generated password.

### 4.3 Exact Steps to Obtain / Generate
1. Choose the initial Super Admin email (e.g., `admin@jadded.eg`).
2. Generate a strong unique password (20+ characters, mixed case, digits, symbols), e.g. via a password manager or `openssl rand -base64 24`.

### 4.4 Where Each Key Goes

| Variable Name | Value | Destination | Consumed By |
| :--- | :--- | :--- | :--- |
| `BOOTSTRAP_ADMIN_EMAIL` | Admin email | **GitHub Secret** (`secrets`) | `.github/workflows/production-cd.yml` → `BootstrapAdmin__Email` |
| `BOOTSTRAP_ADMIN_PASSWORD` | Strong password | **GitHub Secret** (`secrets`) | `.github/workflows/production-cd.yml` → `BootstrapAdmin__Password` |
| `BOOTSTRAP_ADMIN_FULLNAME` | `Jadded Admin` *(optional)* | **GitHub Secret / Variable** | `.github/workflows/production-cd.yml` → `BootstrapAdmin__FullName` |

> **Security Note:** `.github/workflows/production-cd.yml` passes `BootstrapAdmin__Email` and `BootstrapAdmin__Password` via `--set-env-vars` when both GitHub Secrets are set. Once the initial Admin is seeded and additional Admins are promoted in-app, you may rotate or remove `BOOTSTRAP_ADMIN_PASSWORD` if desired.

### 4.5 Smoke Test Checklist
- [ ] Check Cloud Run API startup logs for `BootstrapAdmin created initial Admin account '...'` (first boot) or `BootstrapAdmin ensured Admin role...`.
- [ ] Sign in on Web (`/login`) with the Bootstrap Admin email & password; confirm `role = Admin` and access to admin user-governance endpoints.
- [ ] Confirm social login (`STORY-031`) blocks Admin accounts with `403 SOCIAL_LOGIN_NOT_ALLOWED_FOR_ADMIN`.

### 4.6 Cost & Risk
- **Cost:** $0.
- **Degradation if missing:** `BootstrapAdminSeeder` logs `BootstrapAdmin skipped because Email or Password is not configured` and no initial Admin account is created automatically.

---

## 5. Sprint Status Table (`Needed now | Needed next Sprint | Optional`)

| Integration / Account | Purpose | Sprint | Status |
| :--- | :--- | :--- | :--- |
| **Google Cloud OAuth 2.0 (Web, Android, iOS)** | Google Sign-In across API, Web, Mobile (`STORY-031`, `032`, `033`) | Sprint 2 | **Needed now** |
| **Apple Developer Program (`com.jadded.app`)** | Sign in with Apple on iOS (`STORY-031`, `033` — App Store 4.8) | Sprint 2 | **Needed now** |
| **Resend (or SMTP) Email** | Always-on Email OTP + Ban notifications (`STORY-034`, `007`) | Sprint 2 | **Needed now** |
| **Bootstrap Admin GitHub Secrets** | Initial Super Admin account seeding (`STORY-007`) | Sprint 2 | **Needed now** |
| **Expo EAS (`EXPO_TOKEN`) + `eas env:set`** | Mobile native builds for Google/Apple Sign-In (`STORY-033`) | Sprint 2 | **Needed now** |
| **Cloudflare R2** | Listing multi-photo storage (`EPIC-04` / `STORY-013`) | Sprint 4 | **Needed later (Sprint 4)** |
| **OpenRouter AI** | Hybrid moderation evaluator (`EPIC-05` / `STORY-017`) | Sprint 5 | **Needed later (Sprint 5)** |
| **Paymob / Kashier** | Paid subscriptions & 7-day Boosts (`EPIC-07` / `STORY-027`) | Sprint 7 | **Needed later (Sprint 7)** |
| **Meta WhatsApp Business API** | Feature-flagged WhatsApp OTP (`STORY-006`) | Sprint 7 | **Needed later (Sprint 7)** |
| **Apple Services ID (Web/Android)** | Sign in with Apple on Web | — | **Optional** |
