# Jadded (جَدِّد) — Epics & User Stories Backlog

- **Source BRD:** [02-jadded-marketplace-brd.md](./02-jadded-marketplace-brd.md) (`BRD-002` — Approved)
- **Total Epics:** 8 (`EPIC-00` – `EPIC-07`)
- **Total Stories:** 34 (`STORY-001` – `STORY-034`)
- **Total Story Points:** 149
- **Planned Sprints:** 7

---

## Official 7-Sprint Roadmap

| Sprint | Included Epics / Stories | Story Points | End-of-Sprint Deliverable |
| --- | --- | :---: | --- |
| **Sprint 1 (Done)** | `EPIC-00` (`STORY-001`–`003`) + `STORY-004`, `STORY-005`, `STORY-030` | 22 | Full `Jadded` rename & branding across API/Web/Mobile/CI + user profiles, merchant verification, account deletion & legal pages |
| **Sprint 2 (Done)** | `STORY-031`, `STORY-032`, `STORY-033`, `STORY-034` + `STORY-007` | 21 | Primary Google & Apple Sign-In, mandatory Email OTP for email/password registration, phone-onboarding gate, plus Admin user ban & role governance (completes `EPIC-01` core identity) |
| **Sprint 3 (Done)** | `EPIC-02` (`STORY-008`–`010`) + `EPIC-03` (`STORY-011`–`012`) | 19 | Egypt geo rollout (Alexandria active with ~30 neighborhoods + Coming Soon waitlist), 6-parent/37-sub category tree & pricing rules |
| **Sprint 4 (Done)** | `EPIC-04` (`STORY-013`–`016`) | 20 | R2 multi-photo upload, Structured Condition Card authoring, quota check, My Listings & expiration job |
| **Sprint 5 (Done)** | `EPIC-05` (`STORY-017`–`020`) | 18 | Hybrid moderation evaluator, Admin moderation queue (`NeedsRevision`), buyer reporting & auto-hide |
| **Sprint 6 (Done)** | `EPIC-06` (`STORY-021`–`024`, `STORY-029`) | 26 | Hyper-local proximity feed, `IndividualsOnly` & filters, Condition Card detail, auth-gated WhatsApp, Favorites & Share |
| **Sprint 7 (Done)** | `EPIC-07` (`STORY-025`–`028`) + `STORY-006` | 23 | 4 subscription plans, 7-day Boosts, Launch Promo, Paymob/Kashier + InstaPay/Vodafone Cash, analytics & WhatsApp OTP flag |

---

## `EPIC-00`: Full Codebase Rename & Jadded Brand Identity
**Business Goal:** Rebrand the entire boilerplate codebase (Solution, C# namespaces, Web, Mobile, CI/CD, Swagger) to **Jadded (جَدِّد)** with Emerald Teal (`#0D9488`), Midnight Slate (`#0F172A`), Warm Amber (`#F59E0B`), and Arabic RTL default before building marketplace features.

### `STORY-001`: Rename .NET Solution, Projects, Namespaces & CI/CD Workflows to Jadded
- **As a** developer on the Jadded team
- **I want to** rename the legacy starter `.slnx`, all `.csproj` projects, C# namespaces, `Dockerfile`, and GitHub Actions workflows to `Jadded`
- **So that** the entire backend codebase, artifacts, and CI pipelines reflect the Jadded brand cleanly
- **Story Points:** 5
- **Labels:** `api`, `devops`
- **Acceptance Criteria:**
  1. **Given** the `API/` directory, **When** the legacy starter `.slnx` and all projects/namespaces are renamed to `Jadded.slnx` and `Jadded.*`, **Then** `dotnet build API/Jadded.slnx` succeeds with 0 errors and 0 warnings.
  2. **Given** `Jadded.Tests` including `ArchitectureGuardrailTests`, **When** `dotnet test API/Jadded.slnx --no-build` runs, **Then** all unit and integration tests pass.
  3. **Given** `.github/workflows/ci.yml` and `production-cd.yml`, **When** solution/project paths and service names are updated to `Jadded`, **Then** workflow YAML syntax is valid and references `API/Jadded.slnx`.
- **Technical Tasks:**
  - [ ] API: Rename `.slnx`, `.csproj` folders/files, and all namespaces to `Jadded.*`
  - [ ] API: Update `Dockerfile`, `appsettings*.json`, and `docs/swagger/`
  - [ ] DevOps: Update `.github/workflows/*.yml`

### `STORY-002`: Apply Jadded Brand Tokens, Logo & Arabic RTL Default in Web
- **As a** Web user
- **I want to** see the Jadded (جَدِّد) logo, Emerald Teal/Midnight Slate/Warm Amber theme, and Arabic RTL layout by default
- **So that** the web app feels like an authentic Egyptian consumer marketplace
- **Story Points:** 3
- **Labels:** `web`
- **Acceptance Criteria:**
  1. **Given** `Web/src/config/brand.ts` and `Web/src/app/globals.css`, **When** updated with Jadded name, tagline, `#0D9488` / `#0F172A` / `#F59E0B` tokens, and `IBM Plex Sans Arabic` + `Inter` fonts, **Then** light and dark modes render cleanly with zero contrast regressions.
  2. **Given** a first-time visitor opens the Web app, **When** no locale cookie is set, **Then** the app defaults to Arabic (`ar`, `dir="rtl"`) and allows switching to English (`en`, `dir="ltr"`).
  3. **Given** the single Next.js `Web/` app structure, **When** routes are organized into `(marketplace)` for buyers/sellers and `(admin)/admin/*` for Admins, **Then** both share the same deployment and BFF cookies while `/admin/*` is guarded for `Admin` role only.
  3. **Given** `cd Web`, **When** `pnpm typecheck && pnpm lint && pnpm test && pnpm build` runs, **Then** all checks pass.
- **Technical Tasks:**
  - [ ] Web: Update `brand.ts`, `globals.css`, `layout.tsx`, `package.json`, and SVG logo assets
  - [ ] Web: Configure default `ar` RTL locale and update Vitest tests

### `STORY-003`: Apply Jadded Brand Config, Theme, Logo & i18n in Mobile
- **As a** Mobile user
- **I want to** see the Jadded (جَدِّد) app icon, theme colors, and Arabic RTL default in the Expo app
- **So that** iOS and Android experiences match the Web brand
- **Story Points:** 3
- **Labels:** `mobile`
- **Acceptance Criteria:**
  1. **Given** `Mobile/app.config.js` and `Mobile/lib/theme.ts`, **When** updated to `Jadded` (`com.jadded.app`) and `#0D9488` / `#0F172A` / `#F59E0B` palette, **Then** the app renders Jadded branding in both light and dark themes (Mobile is buyer/seller-only in MVP; Admin Portal is Web-only).
  2. **Given** `cd Mobile`, **When** `npm run typecheck && npm test` runs, **Then** `app-wide-i18n-rtl.test.ts` and all Jest tests pass with 100% EN/AR key parity.
- **Technical Tasks:**
  - [ ] Mobile: Update `app.config.js`, `package.json`, `lib/theme.ts`, and icon/splash assets
  - [ ] Mobile: Update `lib/i18n/` EN/AR brand strings and verify Jest RTL parity

---

## `EPIC-01`: Identity Extensions, Social Auth, Email/WhatsApp OTP & User Governance
**Business Goal:** Support Google & Apple Sign-In as the primary/default auth methods, always-on Email OTP for email/password registration, Individual ("من بيت لبيت") vs Merchant ("تاجر موثّق") accounts, mandatory WhatsApp/phone contact, DB-flagged Meta WhatsApp OTP verification (zero SMS OTP), and Admin user banning.

### `STORY-004`: Extend User Profile with Phone/WhatsApp & Account Type
- **As a** new user registering on Jadded
- **I want to** provide my Egyptian mobile/WhatsApp number and choose my account type (`Individual` or `Merchant`)
- **So that** buyers can reach me and know whether I am an individual homeowner or a dealer
- **Story Points:** 5
- **Labels:** `db`, `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** a registration or profile-update request, **When** `PhoneNumber` is missing or not a valid Egyptian mobile (`^(\+20|0)?1[0125]\d{8}$`), **Then** API returns HTTP `422` validation error.
  2. **Given** `AccountType = Merchant`, **When** `ShowroomName` is empty, **Then** API returns HTTP `422` validation error.
  3. **Given** valid inputs, **When** saved, **Then** `GET /api/v1/auth/me` returns `phoneNumber`, `isPhoneVerified`, `accountType`, `showroomName`, `isVerifiedMerchant`, and registration strictly enforces `role = 'User'` server-side (Admins sign in via shared `/login` with no public Admin signup).
- **Technical Tasks:**
  - [ ] DB: Migration extending `users` table with phone, account type, merchant verification, and ban columns
  - [ ] API: Update Register/Profile handlers, FluentValidation, and `/me` DTO
  - [ ] Web & Mobile: Update Register & Profile screens with EN/AR labels

### `STORY-005`: Merchant Verification Badge & Admin Forced Reclassification
- **As a** Platform Admin
- **I want to** approve verified merchant badges and forcefully reclassify disguised commercial accounts from `Individual` to `Merchant`
- **So that** buyers can trust the "Individuals Only" filter
- **Story Points:** 3
- **Labels:** `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** an Admin calls `POST /api/v1/admin/users/{id}/verify-merchant`, **When** approved, **Then** `IsVerifiedMerchant = true` and `MerchantVerifiedAt` is recorded in audit log.
  2. **Given** an Admin calls `POST /api/v1/admin/users/{id}/reclassify-merchant` on an `Individual` user, **When** executed, **Then** `AccountType` becomes `Merchant`, audit log records reason, and all user listings are immediately excluded from `IndividualsOnly=true` queries.
- **Technical Tasks:**
  - [ ] API: Admin user management endpoints + audit log
  - [ ] Web: Users `DataTable` actions in Admin Portal
  - [ ] Mobile & Web: Display `تاجر موثّق` badge on merchant profiles/listings

### `STORY-006`: DB-Driven Feature Flag for WhatsApp OTP Verification (Meta WhatsApp — No SMS)
- **As a** Platform Admin
- **I want to** toggle phone OTP verification via **WhatsApp only** (never SMS) before first listing or other sensitive business flows using a DB Feature Flag
- **So that** we can control WhatsApp messaging costs and enable phone verification dynamically without redeploying
- **Story Points:** 5
- **Labels:** `db`, `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** `Auth.RequireWhatsAppOtpOnFirstListing = true` and `User.IsPhoneVerified = false`, **When** the user attempts to create a listing, **Then** API returns HTTP `403` `PHONE_VERIFICATION_REQUIRED`.
  2. **Given** an authenticated user requests `POST /api/v1/auth/whatsapp-otp/send` and submits `POST /api/v1/auth/whatsapp-otp/verify`, **When** `IWhatsappGateway` delivers the 6-digit OTP to their Egyptian WhatsApp number (stored SHA-256 hashed in `otp_codes`, `channel = 'whatsapp'`, 10-min TTL, max 5 attempts) and the code matches, **Then** `User.IsPhoneVerified` becomes `true`.
  3. **Given** `Auth.RequireWhatsAppOtpOnFirstListing = false`, **When** a user creates a listing, **Then** WhatsApp OTP is not required (and **SMS OTP is never used anywhere**).
- **Technical Tasks:**
  - [ ] DB: Create `feature_flags` table and seed `Auth.RequireWhatsAppOtpOnFirstListing = false` (reusing `otp_codes` from `STORY-034`)
  - [ ] API: Wire `IWhatsappGateway` + `/api/v1/auth/whatsapp-otp/send` & `/verify` + `FeatureFlag` service + rate limiting (`429 OTP_RATE_LIMITED`)
  - [ ] Web & Mobile: WhatsApp OTP verification modal triggered on `PHONE_VERIFICATION_REQUIRED` with resend timer and EN/AR labels

### `STORY-007`: Admin User Suspension, Ban & Admin Role Governance (`BootstrapAdmin` + Promote/Demote)
- **As a** Platform Admin
- **I want to** seed the initial Admin via environment secrets, promote/demote team members to/from Admin, and ban or suspend abusive users
- **So that** Admin access is tightly governed and scammers are immediately removed from the marketplace
- **Story Points:** 3
- **Labels:** `api`, `web`
- **Acceptance Criteria:**
  1. **Given** `BootstrapAdmin__Email` and `BootstrapAdmin__Password` environment variables are set, **When** the API starts, **Then** the initial Admin is seeded idempotently with `role = 'Admin'` and `IsEmailVerified = true`.
  2. **Given** an Admin promotes or demotes a user via `POST /api/admin/users/{id}/role`, **When** not targeting self (`400 SELF_ROLE_CHANGE_NOT_ALLOWED`) or the last remaining Admin (`409 LAST_ADMIN_PROTECTED`), **Then** the role updates, writes an audit log entry, and immediately revokes refresh/access tokens on demotion.
  3. **Given** an Admin bans non-Admin user `U1` with a mandatory reason (`400 CANNOT_BAN_ADMIN` for self/Admin), **When** committed, **Then** `IsBanned = true`, all `Approved`/`PendingReview` listings of `U1` are hidden (Sprint 4+), all refresh tokens for `U1` are revoked, localized Ban email is sent, and active/subsequent API calls return HTTP `403` `USER_BANNED`. Unbanning clears ban state with optional note and audit log.
- **Technical Tasks:**
  - [ ] API: `BootstrapAdmin` startup seeder + `Promote/Demote` role endpoint + Ban/Unban endpoints + auth/token middleware check + xUnit tests
  - [ ] Web: Admin Users `DataTable` Role & Ban/Unban modals + `/admin/*` Admin-role route guard

### `STORY-030`: Self-Service Account Deletion (`Delete My Account`) & Legal/Safety Pages
- **As a** registered user
- **I want to** permanently delete my account from Mobile, Web, or a public deletion link and view Terms, Privacy, and Safety pages
- **So that** I control my personal data and the app complies with App Store and Google Play policies
- **Story Points:** 3
- **Labels:** `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** an authenticated user confirms `Delete My Account` (`DELETE /api/v1/auth/me`), **When** processed, **Then** user PII is soft-deleted/anonymized, all active listings are hidden, and all refresh/access tokens are revoked.
  2. **Given** Web and Mobile apps, **When** a user navigates to Terms, Privacy Policy, or Safety Tips, **Then** AR (RTL) and EN (LTR) pages render cleanly, including a public web account-deletion link for Google Play compliance.
- **Technical Tasks:**
  - [ ] API: `DELETE /api/v1/auth/me` handler + token revocation + listing hiding + tests
  - [ ] Web & Mobile: Account deletion confirmation dialog + AR/EN Terms, Privacy, and Safety pages

### `STORY-031`: Social Sign-In Backend (Google & Apple OAuth Verification, Account Linking & Phone Onboarding Gate)
- **As a** Web or Mobile user
- **I want to** sign in or register using a verified Google or Apple ID token
- **So that** I can access Jadded in one tap without creating a separate password while keeping account security and seller phone governance intact
- **Story Points:** 5
- **Labels:** `db`, `api`, `devops`
- **Acceptance Criteria:**
  1. **Given** a valid Google or Apple `idToken`, **When** `POST /api/v1/auth/oauth/google` or `POST /api/v1/auth/oauth/apple` verifies it via `IExternalIdentityVerifier` (JWKS), **Then** the API returns HTTP `200` with Jadded JWT + refresh token pair, `User` (`role = 'User'`, `IsEmailVerified = true` when provider email is verified — bypassing Email OTP), and `requiresProfileCompletion = true` if `PhoneNumber` is null.
  2. **Given** a first-time social user whose verified email matches an existing non-deleted `User`, **When** verified (`email_verified = true`), **Then** the external login is linked in `user_external_logins` without creating a duplicate user (and clears `PasswordHash` if the existing account was unverified); unverified emails are rejected with `403 OAUTH_EMAIL_UNVERIFIED` and never auto-link. `Admin` accounts are blocked from social login with `403 SOCIAL_LOGIN_NOT_ALLOWED_FOR_ADMIN`. `DELETE /api/auth/me` also soft-deletes `user_external_logins` and `otp_codes`.
  3. **Given** an Apple first-time sign-in where `fullName` is only sent once by iOS (and email may be an Apple Private Relay address), **When** `fullName` is passed in the request body, **Then** the API persists it on the newly created `User` (falling back cleanly if omitted).
  4. **Given** an invalid/expired token, **When** submitted, **Then** API returns HTTP `401` `OAUTH_TOKEN_INVALID`; **When** the provider has no configured `ClientIds`, **Then** API returns HTTP `503` `OAUTH_PROVIDER_UNCONFIGURED`; **When** the linked user is banned (`IsBanned = true`), **Then** API returns HTTP `403` `USER_BANNED`.
  5. **Given** a social-login user with `PhoneNumber = null`, **When** they browse or favorite listings, **Then** requests succeed; **When** they attempt to create a listing, **Then** API returns HTTP `403` `PROFILE_PHONE_REQUIRED` until they complete their Egyptian mobile/WhatsApp number via profile update.
  6. **Given** `POST /api/v1/auth/oauth/{provider}`, **Then** endpoints are `[AllowAnonymous]`, protected by `RateLimitingSetup.AuthPolicy`, and never allow setting `role = 'Admin'`.
- **Technical Tasks:**
  - [ ] DB: Migration `0003_user_external_logins.sql` creating `public.user_external_logins` (`id`, `user_id`, `provider`, `provider_subject`, `provider_email`, audit + soft-delete columns, partial unique index on `(provider, provider_subject) WHERE is_deleted = false`)
  - [ ] API: `UserExternalLogin` entity (`BaseSoftDeleteAuditableEntity<Guid>`) + EF Core snake_case configuration + `GoogleOAuthLoginHandler` + `AppleOAuthLoginHandler` + shared `SocialLoginService` + `AuthController` endpoints (`[EnableRateLimiting(RateLimitingSetup.AuthPolicy)]`)
  - [ ] API Tests: xUnit unit + HTTP tests mocking `IExternalIdentityVerifier` (new user, verified-email linking, Apple private relay + `fullName`, invalid token `401`, unconfigured `503`, banned `403`)
- **Integration Prerequisites (Backend / Cloud Run):**
  - `OAuth__Google__ClientIds__0..2`: Google Web Client ID, iOS Client ID, and Android Client ID
  - `OAuth__Apple__ClientIds__0..1`: iOS Bundle ID (`com.jadded.app`) + optional Apple Services ID

### `STORY-032`: Web Google Sign-In Integration (GIS Button, BFF HttpOnly Cookies & Profile Completion)
- **As a** Web user
- **I want to** click "Continue with Google" on `/login` and `/register` in Arabic or English
- **So that** I can sign in seamlessly and complete my Egyptian phone/WhatsApp number if needed
- **Story Points:** 3
- **Labels:** `web`
- **Acceptance Criteria:**
  1. **Given** `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is configured, **When** a user visits `/login` or `/register`, **Then** a localized AR/EN "Continue with Google" button renders prominently as the **primary / default** auth option above the email/password form in light and dark modes (and hides gracefully when unset).
  2. **Given** the user completes Google Sign-In, **When** the Web client posts the `idToken` to BFF `POST /api/auth/oauth-google`, **Then** BFF forwards to `POST /api/auth/oauth/google`, sets HttpOnly auth cookies, forwards `X-Request-Id`, and redirects to `/complete-profile` if `requiresProfileCompletion = true` (with a "Skip for now / تخطي الآن" option) or `/` otherwise.
  3. **Given** `USER_BANNED` or `OAUTH_TOKEN_INVALID` is returned, **When** displayed, **Then** localized Arabic/English error messages render with no raw English leaks.
- **Technical Tasks:**
  - [ ] Web: Add `NEXT_PUBLIC_GOOGLE_CLIENT_ID` to `Web/src/config/env.ts` and `production-cd.yml`
  - [ ] Web: Integrate Google Identity Services (`@react-oauth/google` or GIS script) + localized `GoogleSignInButton` on `/login` and `/register`
  - [ ] Web: Add `oauth-google` action in `Web/src/app/api/auth/[action]/route.ts` + `/complete-profile` onboarding page (`PhoneNumber` + `AccountType` + `ShowroomName`) + Vitest tests
- **Integration Prerequisites (Google Cloud Console — Web):**
  - Create **OAuth 2.0 Client ID (Web application)** in Google Cloud Console
  - Configure **Authorized JavaScript Origins** (`http://localhost:3000`, Staging URL, Production Cloud Run URL) and OAuth Consent Screen

### `STORY-033`: Mobile Native Google Sign-In & Sign in with Apple (iOS App Store Guideline 4.8 Compliant)
- **As a** Mobile user on iOS or Android
- **I want to** sign in natively with my Google account (iOS & Android) or my Apple ID (iOS)
- **So that** onboarding takes seconds and the iOS build satisfies App Store Review Guideline 4.8
- **Story Points:** 5
- **Labels:** `mobile`, `devops`
- **Acceptance Criteria:**
  1. **Given** a Mobile user on `/login` or `/register` (Android or iOS), **When** `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` is configured, **Then** a localized AR/EN "Continue with Google" button renders as the **primary / default** sign-in option (alongside Apple Sign-In on iOS), triggers native Google Sign-In, exchanges `idToken` with `POST /api/v1/auth/oauth/google`, and persists the session in `expo-secure-store`.
  2. **Given** an iOS device where `AppleAuthentication.isAvailableAsync()` is `true`, **When** the user taps the native Apple Sign-In button, **Then** `expo-apple-authentication` requests `FULL_NAME` + `EMAIL` scopes, exchanges `identityToken` (+ first-time `fullName`) with `POST /api/v1/auth/oauth/apple`, and persists the session in `expo-secure-store`.
  3. **Given** `requiresProfileCompletion = true`, **When** authentication succeeds, **Then** Mobile navigates to `/(auth)/complete-profile` to collect Egyptian mobile/WhatsApp number and `AccountType` (with a "Skip for now / تخطي الآن" option).
  4. **Given** `cd Mobile`, **When** `npm run typecheck && npm test` runs, **Then** `app-wide-i18n-rtl.test.ts` and all Jest tests pass with 100% EN/AR key parity.
- **Technical Tasks:**
  - [ ] Mobile: Install `expo-apple-authentication` and `@react-native-google-signin/google-signin`; update `Mobile/app.config.js` (`ios.usesAppleSignIn: true`, Google URL scheme plugin)
  - [ ] Mobile: Add `lib/api/social-auth.ts`, `SocialAuthButtons` component, `/(auth)/complete-profile.tsx`, and EN/AR i18n keys + Jest mocks/tests
- **Integration Prerequisites (Google Cloud Console & Apple Developer Portal):**
  - **Google Cloud Console:** Android OAuth Client ID (with debug & EAS release SHA-1 fingerprints), iOS OAuth Client ID (`com.jadded.app` + reversed client ID URL scheme), and Web Client ID (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`)
  - **Apple Developer Portal:** Enable **Sign in with Apple** capability on App ID `com.jadded.app` (requires paid Apple Developer Program account for EAS iOS build)

### `STORY-034`: Mandatory Email OTP Verification for Email/Password Registration (Always-On)
- **As a** user registering with Email & Password
- **I want to** confirm my email via a 6-digit Email OTP code
- **So that** fake/unowned email accounts are prevented at signup without needing expensive SMS OTP
- **Story Points:** 5
- **Labels:** `db`, `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** a user submits valid Email + Password registration, **When** created, **Then** `User.IsEmailVerified = false`, the API always sends a 6-digit Email OTP via existing Dual Email (`Resend` / `SMTP`, **no feature flag**, always enabled), stores the SHA-256 hashed code in `otp_codes` (`channel = 'email'`, 10-min TTL, max 5 attempts), and returns `requiresEmailVerification = true`. Re-registering an unverified Email+Password account refreshes pending details and sends a new OTP (respecting 60s cooldown). Existing dev rows are backfilled `is_email_verified = true` and `BootstrapAdminSeeder` sets `IsEmailVerified = true`.
  2. **Given** an unverified email/password user attempts to sign in (`POST /api/auth/login`), **When** credentials match, **Then** API blocks token issuance with HTTP `403 EMAIL_VERIFICATION_REQUIRED` (without auto-sending OTP) and triggers the Email OTP screen.
  3. **Given** the user submits a valid 6-digit code to `POST /api/auth/email-otp/verify`, **When** verified within TTL and attempt limit, **Then** `User.IsEmailVerified` becomes `true`, the OTP row is marked `ConsumedAt = now`, and API returns JWT + refresh tokens.
  4. **Given** an invalid, expired, or >5-attempt OTP, **When** submitted, **Then** API returns HTTP `400 OTP_INVALID_OR_EXPIRED`; **When** `POST /api/auth/email-otp/resend` is called before the 60-second cooldown or over 5/hour rate limit, **Then** API returns HTTP `429 OTP_RATE_LIMITED` (invalidating prior unused OTPs on valid resend, and returning generic `200 OK` for unknown/already-verified emails).
  5. **Given** a user signs in via Google or Apple (`STORY-031`), **When** provider email is verified, **Then** `IsEmailVerified = true` is set automatically and Email OTP is skipped.
- **Technical Tasks:**
  - [ ] DB: Migration adding `users.is_email_verified` (`boolean NOT NULL DEFAULT false`) and `public.otp_codes` table (shared by Email & WhatsApp channels)
  - [ ] API: `OtpCode` entity + `EmailOtpService` (AR/EN HTML OTP email via `IEmailSender`) + `VerifyEmailOtpHandler` + `ResendEmailOtpHandler` + `LoginHandler` guard + xUnit tests
  - [ ] Web & Mobile: 6-digit Email OTP verification screen/modal with 60s resend countdown and full EN/AR RTL parity

---

## `EPIC-02`: Egypt Geo Catalog & Hyper-Local Rollout Controls
**Business Goal:** Seed all 27 Egyptian governorates and major districts with coordinates and `IsActive` flags so Jadded launches in **Alexandria (`الإسكندرية`, ~30 neighborhoods)** first, shows "قريباً" + Waitlist for inactive governorates, and expands smoothly in phases (**Phase 2: Greater Cairo → Phase 3: Delta → Phase 4: Upper Egypt, Sinai, Canal & Red Sea**) with Haversine proximity sorting.

### `STORY-008`: Egypt Governorates & Districts Schema + Full Alexandria Seed & Geo Waitlist Table
- **As a** Platform Architect
- **I want to** store all 27 Egyptian governorates and major districts with `Latitude`, `Longitude`, and `IsActive` flags, plus a `geo_waitlist` table
- **So that** Jadded launches with complete Alexandria neighborhood coverage while recording user demand for upcoming governorates
- **Story Points:** 3
- **Labels:** `db`, `api`
- **Acceptance Criteria:**
  1. **Given** the SQL migration runs, **When** seed data is applied, **Then** **Alexandria (`الإسكندرية`)** and all ~30 major neighborhoods (المنتزه، المعمورة، أبو قير، المندرة، العصافرة، ميامي، سيدي بشر، فيكتوريا، السيوف، لوران، سان ستيفانو، جليم، زيزينيا، باكوس، فلمنج، رشدي، كفر عبده، سيدي جابر، سموحة، سبورتنج، الإبراهيمية، كامب شيزار، الشاطبي، الأزاريطة، محطة الرمل، المنشية، محرم بك، كرموز، الورديان، العجمي / البيطاش / الهانوفيل، العامرية، كينج مريوط، برج العرب الجديدة) have `IsActive = true`, while all other 26 governorates (Greater Cairo, Delta, Upper Egypt, Sinai, Canal, Red Sea) and their major districts have `IsActive = false`.
  2. **Given** a district row, **When** inspected, **Then** it includes `NameAr`, `NameEn`, `Slug`, `Latitude`, `Longitude`, `GovernorateId`, and `IsActive`.
  3. **Given** `geo_waitlist` table, **When** created, **Then** it stores `GovernorateId`, optional `DistrictId`, optional `UserId`, `Email`/`PhoneNumber`, and standard audit/soft-delete columns.
- **Technical Tasks:**
  - [ ] DB: Migration for `governorates`, `districts`, and `geo_waitlist` + comprehensive Egypt seed script (Alexandria active)
  - [ ] API: EF Core entities and configurations

### `STORY-009`: Admin Geo Rollout Management (`IsActive` Toggle + Waitlist Demand Insights)
- **As a** Platform Admin
- **I want to** enable or disable governorates and districts from the Admin Portal and see waitlist demand counts per governorate
- **So that** we can expand in phases (**Greater Cairo → Delta → Upper Egypt & Sinai**) live without code deployments based on real demand
- **Story Points:** 3
- **Labels:** `api`, `web`
- **Acceptance Criteria:**
  1. **Given** Admin toggles Cairo (`القاهرة`) `IsActive = true` via `PATCH /api/v1/admin/geo/governorates/{id}`, **When** saved, **Then** Cairo districts immediately flip to active in `GET /api/v1/geo/catalog` and `GET /api/v1/geo/active`.
  2. **Given** Admin opens the Geo Rollout `DataTable`, **When** rendered, **Then** each governorate displays its `IsActive` status and `waitlistCount` so Marketing can prioritize upcoming launches.
  3. **Given** a governorate or district has `IsActive = false`, **When** a seller submits a listing in its district, **Then** API returns HTTP `422` `GEO_AREA_INACTIVE`.
- **Technical Tasks:**
  - [ ] API: Admin Geo DataTable query (with `waitlistCount`) + toggle endpoints
  - [ ] Web: Admin Geo Rollout `DataTable` page

### `STORY-010`: Public Geo Catalog Selector (`قريباً` + Waitlist), Default Alexandria Landing & Haversine Proximity Utility
- **As a** buyer or seller
- **I want to** land directly on active Alexandria listings, pick my neighborhood (or see a "قريباً" Coming Soon + Notify-Me option if I pick another governorate), and rank listings by real distance (km)
- **So that** campaign visitors browse immediately without friction while users in other governorates can join the launch waitlist
- **Story Points:** 5
- **Labels:** `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** `GET /api/v1/geo/catalog`, **When** called, **Then** all 27 governorates return (active first — Alexandria at top with `isActive = true` — followed by inactive governorates with `isActive = false`), while `GET /api/v1/geo/active` returns active governorates/districts only.
  2. **Given** a first-time guest visits Web or Mobile (including from a marketing campaign), **When** no location is saved yet, **Then** the app defaults automatically to **Alexandria (`الإسكندرية`, `Full Governorate`)** with zero blocking popups so live listings display immediately.
  3. **Given** a user selects an inactive governorate/district (e.g., Cairo or Mansoura), **When** selected in the geo selector, **Then** UI shows a localized AR/EN **"قريباً" (Coming Soon)** card with a **"بلّغني لما نفتح" (Notify Me)** form (`POST /api/v1/geo/waitlist`) plus a quick button to browse Alexandria listings.
  4. **Given** a seller opens "Create Listing" (`STORY-014`) and picks an inactive governorate, **When** selected, **Then** UI shows a friendly Coming Soon warning + Notify-Me option before submit (while API enforces `422 GEO_AREA_INACTIVE`).
  5. **Given** a buyer selects Smouha (`سموحة`, `lat/lng`), **When** Haversine distance is computed, **Then** Smouha = `0 km`, nearby Alexandria districts (Sidi Gaber, Kafr Abdo, Roushdy, etc.) order by ascending km, and radius presets support `Same District (0 km)`, `10 km`, `25 km`, and `Full Governorate`.
- **Technical Tasks:**
  - [ ] API: `GET /api/v1/geo/catalog`, `GET /api/v1/geo/active`, `POST /api/v1/geo/waitlist` + SQL/EF Haversine distance helper + unit tests
  - [ ] Web & Mobile: Cascading Governorate → District selector with `قريباً` badge, Coming Soon + Notify-Me card, and zero-friction Alexandria default

---

## `EPIC-03`: Dynamic Home Goods Categories & Per-Category Moderation Rules
**Business Goal:** Model all household item categories with structured attributes and Admin-configurable `MinAllowedPriceEgp`, `AutoApproveMaxPriceEgp`, and `ForceAdminReview` rules.

### `STORY-011`: Home Goods Category Hierarchy, Attributes & Pricing Rules Seed
- **As a** Product Owner
- **I want to** seed the 6 parent categories and 37 subcategories (Large Appliances, Small Appliances, Furniture, Carpets & Furnishings, Kitchen & Homeware, Decor & Lighting) with attribute schemas and moderation thresholds
- **So that** sellers enter structured details and spam prices are blocked per category
- **Story Points:** 5
- **Labels:** `db`, `api`
- **Acceptance Criteria:**
  1. **Given** the category migration & seed run, **When** `GET /api/categories` is called, **Then** all 6 parent categories and 37 subcategories return with `NameAr`, `NameEn`, `AttributeSchemaJson`, `MinAllowedPriceEgp`, `AutoApproveMaxPriceEgp`, and `ForceAdminReview`.
  2. **Given** "Refrigerators" (`ثلاجات`), **When** seeded, **Then** `AttributeSchemaJson` defines `brand` (required), `approxAgeYears`, `repairedBefore`, and `capacity`, with `MinAllowedPriceEgp = 1500` and `AutoApproveMaxPriceEgp = 3000`.
- **Technical Tasks:**
  - [ ] DB: Migration for `categories` + seed script for 6 parent / 37 subcategories
  - [ ] API: Category entity, EF config, and `GET /api/v1/categories` endpoint

### `STORY-012`: Admin Category & Per-Category Moderation Rules CRUD
- **As a** Platform Admin
- **I want to** edit category minimum prices, auto-approve caps, and force-review flags in the Admin Portal
- **So that** I can tune anti-fraud thresholds per category without code changes
- **Story Points:** 3
- **Labels:** `api`, `web`
- **Acceptance Criteria:**
  1. **Given** Admin updates "Refrigerators" `MinAllowedPriceEgp` to `2000` and `AutoApproveMaxPriceEgp` to `1000`, **When** saved, **Then** subsequent listing submissions immediately enforce the new thresholds.
  2. **Given** `AutoApproveMaxPriceEgp > 0 && AutoApproveMaxPriceEgp < MinAllowedPriceEgp`, **When** validated, **Then** API rejects with HTTP `422 INVALID_CATEGORY_PRICE_RANGE` (`AutoApproveMaxPriceEgp = 0` disables auto-approve). Strictly 2 levels (`422 CATEGORY_DEPTH_EXCEEDED`), soft deactivation via `IsActive` (`409 CATEGORY_HAS_ACTIVE_CHILDREN`), and validated JSON editor in Admin UI.
- **Technical Tasks:**
  - [ ] API: Admin Category CRUD endpoints + FluentValidation
  - [ ] Web: Admin Categories `DataTable` + Edit Rule modal

---

## `EPIC-04`: Listing Authoring, R2 Media Upload & Seller Lifecycle
**Business Goal:** Enable sellers to upload 3–8 real photos to Cloudflare R2, complete the Structured Condition Card, respect subscription quotas, and manage their listings.

### `STORY-013`: Cloudflare R2 Multi-Image Upload Endpoint & Client Dropzone
- **As a** seller
- **I want to** upload 3 to 8 real photos of my item quickly and securely
- **So that** buyers can inspect the actual condition before contacting me
- **Story Points:** 5
- **Labels:** `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** a file exceeding 5 MB or non-image MIME/magic bytes, **When** uploaded to `POST /api/v1/listings/media`, **Then** API returns HTTP `422`.
  2. **Given** valid JPEG/PNG/WebP images, **When** uploaded, **Then** they are stored in Cloudflare R2 (or Local dev storage) and return `{ storageKey, url }`.
  3. **Given** Web and Mobile authoring forms, **When** seller attaches photos, **Then** UI shows upload progress, reorder/primary selection, and enforces 3–8 photo bounds.
- **Technical Tasks:**
  - [ ] API: Wire `IFileStorage` (R2/S3/Local) upload endpoint with magic-byte validation
  - [ ] Web & Mobile: Multi-photo uploader with primary image badge and deletion

### `STORY-014`: Create Listing with Structured Condition Card & Quota Enforcement
- **As a** seller
- **I want to** publish a household item listing with its category, district, condition grade, price, and photos
- **So that** nearby buyers can find and evaluate it transparently
- **Story Points:** 8
- **Labels:** `db`, `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** a seller's `Approved + PendingReview + NeedsRevision` count equals their active plan's `MaxActiveListings`, **When** creating a new listing, **Then** API returns HTTP `403` `LISTING_QUOTA_EXCEEDED`.
  2. **Given** `Condition == WorkingWithNotes` and `DefectDescription` is blank, **When** submitted, **Then** API returns HTTP `422` `DEFECT_DESCRIPTION_REQUIRED`.
  3. **Given** fewer than 3 or more than 8 photos, **When** submitted, **Then** API returns HTTP `422` `LISTING_MIN_PHOTOS_REQUIRED`.
  4. **Given** valid payload and `Idempotency-Key` header, **When** submitted twice, **Then** only one listing is created.
- **Technical Tasks:**
  - [ ] DB: Migration for `listings` and `listing_photos`
  - [ ] API: `CreateListing` vertical slice + FluentValidation + quota check + idempotency
  - [ ] Web & Mobile: Multi-step / structured "Post Listing" form

### `STORY-015`: Seller "My Listings" Management, Mark Sold & Resubmit Revision
- **As a** seller
- **I want to** view my listings, mark items as sold, edit details, or resubmit `NeedsRevision` listings
- **So that** I keep my quota free and fix admin feedback without starting over
- **Story Points:** 5
- **Labels:** `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** a listing in `NeedsRevision` with `ModerationNote`, **When** seller edits and calls `POST /api/v1/listings/{id}/resubmit`, **Then** status transitions to `PendingReview` without consuming additional quota.
  2. **Given** a listing not in `NeedsRevision`, **When** `resubmit` is called, **Then** API returns HTTP `409` `LISTING_NOT_RESUBMITTABLE`.
  3. **Given** seller clicks "Mark as Sold", **When** `POST /api/v1/listings/{id}/mark-sold` succeeds, **Then** listing status becomes `Sold`, disappears from public feed, and frees 1 quota slot.
- **Technical Tasks:**
  - [ ] API: `GetMyListings`, `UpdateListing`, `ResubmitListing`, `MarkListingSold`, `DeleteListing`
  - [ ] Web & Mobile: "My Listings" dashboard with status badges and Admin revision note banner

### `STORY-016`: Listing Auto-Expiration Background Job
- **As a** Platform Operator
- **I want to** automatically expire `Approved` listings once their plan duration (`ExpiresAt`) passes
- **So that** stale sold/abandoned listings do not clutter search results
- **Story Points:** 2
- **Labels:** `api`, `db`
- **Acceptance Criteria:**
  1. **Given** an `Approved` listing has `ExpiresAt <= UtcNow`, **When** the Hangfire recurring job runs, **Then** its status transitions to `Expired` and the seller receives a notification.
- **Technical Tasks:**
  - [ ] API: Hangfire recurring job in `Jadded.BackgroundJobs` + unit test

---

## `EPIC-05`: Hybrid Moderation Queue, Abuse Reports & Auto-Hide Engine
**Business Goal:** Protect marketplace quality using DB-driven per-category rules, first-listing pre-moderation, revision loops, and community-driven auto-hide reporting.

### `STORY-017`: Hybrid Moderation Rule Evaluator (First Listing + Category Thresholds)
- **As a** Platform Admin
- **I want to** automatically evaluate every submitted listing against user history, condition grade, and category rules
- **So that** trusted low-risk listings go live fast while risky or first-time listings are reviewed
- **Story Points:** 5
- **Labels:** `api`
- **Acceptance Criteria:**
  1. **Given** `Condition != NeedsMaintenance` and `PriceEgp < Category.MinAllowedPriceEgp`, **When** submitted, **Then** API rejects with HTTP `422` `CATEGORY_PRICE_BELOW_MINIMUM`.
  2. **Given** `Condition == NeedsMaintenance`, **When** `PriceEgp >= max(Category.MinAllowedPriceEgp * 0.30, LargeApplianceFloor250)`, **Then** price validation passes so repairable items can be sold to technicians.
  3. **Given** seller has 0 prior `Approved` listings, **When** submitted at any valid price, **Then** initial status is `PendingReview`.
  4. **Given** established seller submits `PriceEgp <= Category.AutoApproveMaxPriceEgp` and `ForceAdminReview == false`, **When** submitted, **Then** initial status is `Approved`; otherwise `PendingReview`.
- **Technical Tasks:**
  - [ ] API: `ListingModerationPolicy` domain service + comprehensive xUnit test matrix

### `STORY-018`: Admin Moderation Queue (`Approve`, `NeedsRevision`, `Reject`)
- **As a** Platform Admin
- **I want to** review `PendingReview` listings in a `DataTable` and approve, request revision with a note, or reject them
- **So that** only accurate, clear listings reach buyers
- **Story Points:** 5
- **Labels:** `api`, `web`
- **Acceptance Criteria:**
  1. **Given** Admin clicks `NeedsRevision` without a comment, **When** submitted, **Then** API returns HTTP `422`.
  2. **Given** Admin approves or requests revision or rejects, **When** committed, **Then** listing status updates, audit log is recorded, and seller receives an email/push notification.
  3. **Given** Admin filters Moderation Queue in `Web/`, **When** `سوبر بيت` (`Pro Unlimited`) sellers have pending items, **Then** they sort to the top of the queue by `PriorityWeight`.
- **Technical Tasks:**
  - [ ] API: Admin moderation DataTable query + `Approve` / `RequestRevision` / `Reject` endpoints + notifications
  - [ ] Web: Admin Moderation Queue `DataTable` + Photo/Condition review drawer

### `STORY-019`: Buyer Abuse Reporting & Configurable Auto-Hide Engine
- **As a** buyer
- **I want to** report listings with fake prices, wrong conditions, or disguised dealers
- **So that** misleading listings are automatically hidden until reviewed
- **Story Points:** 5
- **Labels:** `db`, `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** an authenticated user reports a listing twice, **When** the 2nd report is sent, **Then** API returns HTTP `409` `DUPLICATE_REPORT`.
  2. **Given** `Moderation.AutoHideReportThreshold = 3`, **When** the 3rd distinct user submits a report, **Then** the listing transitions to `SuspendedByReports` and disappears from public search.
- **Technical Tasks:**
  - [ ] DB: Migration for `listing_reports` + seed `Moderation.AutoHideReportThreshold = 3`
  - [ ] API: `ReportListing` handler + auto-hide threshold check + rate limiting
  - [ ] Web & Mobile: "Report Listing" modal on Listing Detail screen

### `STORY-020`: Admin Abuse Reports Resolution Queue
- **As a** Platform Admin
- **I want to** review reported and auto-suspended listings and either dismiss reports or uphold them
- **So that** false reports are restored and genuine violations are penalized
- **Story Points:** 3
- **Labels:** `api`, `web`
- **Acceptance Criteria:**
  1. **Given** a `SuspendedByReports` listing, **When** Admin dismisses reports, **Then** reports are marked `Dismissed` and listing returns to `Approved`.
  2. **Given** Admin upholds a report, **Then** listing transitions to `Rejected` and Admin can optionally trigger user ban/reclassification.
- **Technical Tasks:**
  - [ ] API: Admin reports DataTable + `Dismiss` / `Uphold` endpoints
  - [ ] Web: Admin Reports `DataTable` view

---

## `EPIC-06`: Hyper-Local Discovery, Smart Filtering & Direct Contact
**Business Goal:** Deliver fast, location-first browsing with the "Individuals Only" filter, full condition transparency, and auth-gated Phone/WhatsApp contact tracking.

### `STORY-021`: Public Proximity Feed & Geo-Scoped `سوبر بيت` Priority Placement
- **As a** buyer
- **I want to** see `Approved` listings near my selected district sorted from closest to farthest, with `سوبر بيت` listings prioritized only within my area
- **So that** I find relevant nearby items without seeing ads from faraway governorates
- **Story Points:** 8
- **Labels:** `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** a buyer selects Smouha (Alexandria) with `25 km` (or `Full Governorate`) radius, **When** `GET /api/v1/listings` runs, **Then** only active listings within that scope are returned (Cairo/other governorates excluded even if `سوبر بيت`).
  2. **Given** two listings within the buyer's active scope, **When** one belongs to `سوبر بيت` (`PriorityWeight` highest) or has an active 7-day `Boost` (`IsFeatured = true`), **Then** it ranks above standard listings, and ties break by ascending Haversine km distance then `CreatedAt DESC`.
  3. **Given** a non-`Approved` listing (`PendingReview`, `Sold`, `SuspendedByReports`), **When** queried publicly, **Then** it is never returned.
- **Technical Tasks:**
  - [ ] API: Keyset/offset public discovery query with bounding-box + Haversine + priority sort + tests
  - [ ] Web & Mobile: Home discovery feed with distance badge (`~4 كم منك`) and skeleton loading

### `STORY-022`: Advanced Filtering (`IndividualsOnly`, Category, Condition, Price, Radius)
- **As a** buyer
- **I want to** filter listings by "Individuals Only (من بيت لبيت)", category, condition grade, price range, and coastal-friendly distance radius (`Same District`, `10 km`, `25 km`, `Full Governorate`)
- **So that** whether I am furnishing a flat or a technician looking for repairable items, I find exact matches fast
- **Story Points:** 5
- **Labels:** `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** `IndividualsOnly = true`, **When** queried, **Then** all `Merchant` listings are excluded.
  2. **Given** `Condition = NeedsMaintenance` + `Category = Appliances`, **When** queried, **Then** only matching repairable appliances return.
  3. **Given** Web URL state (`nuqs`), **When** filters change, **Then** filter state persists in URL query params and `keepPreviousData` prevents layout flicker.
- **Technical Tasks:**
  - [ ] API: Filter specification on `GET /api/v1/listings`
  - [ ] Web: Filter bar + `nuqs` URL sync + "من بيت لبيت (أفراد فقط)" prominent pill toggle
  - [ ] Mobile: Filter bottom sheet with EN/AR labels

### `STORY-023`: Listing Detail Page with Structured Condition Card & Gallery
- **As a** buyer
- **I want to** view high-res photos, full Structured Condition Card, defect notes, category attributes, and seller badge
- **So that** I know the exact state of the item before messaging the seller
- **Story Points:** 5
- **Labels:** `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** a buyer opens `GET /api/v1/listings/{id}`, **When** viewed, **Then** `ViewCount` increments and response includes photos, condition grade, `DefectDescription`, `AttributesJson`, district/governorate, and seller public summary (without phone number yet).
  2. **Given** seller is `Individual`, **When** rendered, **Then** badge reads "فرد — من بيت لبيت"; **Given** `IsVerifiedMerchant == true`, **Then** badge reads "تاجر موثّق".
- **Technical Tasks:**
  - [ ] API: `GetListingDetail` endpoint
  - [ ] Web & Mobile: Listing Detail page with swipeable gallery + Condition Card + Seller Card

### `STORY-024`: Auth-Gated Phone & WhatsApp Reveal + Click Analytics & Safety Banner
- **As a** buyer
- **I want to** see an anti-scam safety tip and click to reveal the seller's phone number or open a pre-filled WhatsApp chat once signed in
- **So that** I can arrange inspection directly while protecting sellers from anonymous scraping
- **Story Points:** 5
- **Labels:** `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** an unauthenticated guest calls `POST /api/v1/listings/{id}/contact-reveal`, **When** executed, **Then** API returns HTTP `401` `CONTACT_AUTH_REQUIRED` and UI prompts sign-in.
  2. **Given** an authenticated buyer views the contact CTA on Web or Mobile, **When** displayed, **Then** a Safety Tip Banner (*"عاين وجرّب الجهاز بنفسك قبل الدفع — لا تحوّل عربون قبل المعاينة"*) is shown above the Call/WhatsApp buttons.
  3. **Given** an authenticated buyer calls `contact-reveal` with `channel=whatsapp`, **When** succeeded, **Then** `WhatsAppClickCount` increments by 1 and API returns phone + `https://wa.me/20...?text=...` pre-filled with listing title and URL.
  4. **Given** rate limit threshold on `contact-reveal`, **When** exceeded, **Then** API returns HTTP `429`.
- **Technical Tasks:**
  - [ ] API: `RevealContact` endpoint + rate limiting + click counter
  - [ ] Web & Mobile: Safety Tip Banner + Call & WhatsApp CTA buttons with auth redirect return-URL

### `STORY-029`: Favorites (`❤️`) & Listing Share with OpenGraph Preview
- **As a** buyer
- **I want to** save listings to my Favorites and share listing links with rich previews on WhatsApp
- **So that** I can compare options and get family feedback before buying
- **Story Points:** 3
- **Labels:** `db`, `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** an authenticated buyer calls `POST /api/v1/favorites/{listingId}` or `DELETE /api/v1/favorites/{listingId}`, **When** persisted, **Then** `GET /api/v1/favorites` returns their saved listings cleanly.
  2. **Given** a user shares a listing link on Web or Mobile, **When** pasted into WhatsApp, **Then** OpenGraph meta tags render the primary photo, title, and EGP price.
- **Technical Tasks:**
  - [ ] DB: Migration for `listing_favorites`
  - [ ] API: Favorite/Unfavorite/List endpoints
  - [ ] Web & Mobile: Heart toggle button, Favorites page/tab, OpenGraph metadata, and native/WhatsApp share button

---

## `EPIC-07`: Subscription Plans, Launch Promo & Dual Payments
**Business Goal:** Monetize via 4 configurable monthly tiers (`بداية`, `توضيب`, `عِزال`, `سوبر بيت`), support a toggleable Launch Promo, and accept both online (Paymob/Kashier) and manual (InstaPay/Vodafone Cash) payments.

### `STORY-025`: Subscription Plans Schema, Seed (`بداية`, `توضيب`, `عِزال`, `سوبر بيت`) & Launch Promo Flag
- **As a** Platform Admin
- **I want to** manage subscription plan prices, listing limits, durations, and the Launch Promo feature flag from the Admin Portal
- **So that** we can run free launch campaigns and adjust pricing anytime without redeploying
- **Story Points:** 5
- **Labels:** `db`, `api`, `web`
- **Acceptance Criteria:**
  1. **Given** initial migration & seed, **When** `GET /api/v1/subscriptions/plans` is called, **Then** 4 plans return: `starter` (1, 0 EGP), `home_refresh` (5, 150 EGP), `full_move` (20, 450 EGP, 2x 7-day Boosts), `pro_unlimited` (unlimited, 1200 EGP), plus `Subscriptions.SingleBoostPriceEgp = 50` seeded in `feature_flags`.
  2. **Given** `Subscriptions.LaunchPromoEnabled = true` and `LaunchPromoPlanCode = home_refresh`, **When** an unsubscribed user checks quota, **Then** effective quota reflects `home_refresh` (5 listings) with promo badge shown in UI.
  3. **Given** a `عِزال` seller applies a Boost via `POST /api/v1/listings/{id}/boost`, **When** applied, **Then** `IsFeatured = true` and `FeaturedUntil = now + 7 days`, decrementing remaining monthly Boosts.
- **Technical Tasks:**
  - [ ] DB: Migration for `subscription_plans`, `user_subscriptions`, `manual_payment_proofs` + seed
  - [ ] API: Plan query + Admin CRUD + Launch Promo evaluator
  - [ ] Web: Admin Plans & Promo Flags management view

### `STORY-026`: Online Subscription Checkout & Webhook Activation (Paymob / Kashier)
- **As a** seller
- **I want to** pay for a subscription tier online via card/wallet through Paymob or Kashier
- **So that** my higher listing quota activates automatically within seconds
- **Story Points:** 5
- **Labels:** `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** a seller selects `توضيب` and calls `POST /api/v1/subscriptions/checkout` (`provider=Paymob|Kashier`), **When** initiated, **Then** API creates a `PendingPayment` subscription and returns the provider checkout URL.
  2. **Given** a valid signed provider webhook arrives for payment success, **When** processed, **Then** `UserSubscription` becomes `Active` (`StartsAt = now`, `EndsAt = now + 30d`) idempotently.
  3. **Given** an invalid webhook signature, **When** received, **Then** API returns HTTP `401` and does not activate.
- **Technical Tasks:**
  - [ ] API: Wire existing `IPaymentProvider` (Paymob/Kashier) + webhook handler + idempotency tests
  - [ ] Web & Mobile: Pricing/Upgrade page + checkout redirect/webview + success callback page

### `STORY-027`: Manual InstaPay / Vodafone Cash Proof Submission & Admin Verification Queue
- **As a** seller
- **I want to** see Admin-configured InstaPay/Vodafone Cash details, transfer externally, and upload my transfer screenshot and unique reference number
- **So that** I can subscribe easily even without a bank card
- **Story Points:** 5
- **Labels:** `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** seller submits `POST /api/v1/subscriptions/manual-proof` without `ReferenceNumber` or `ScreenshotUrl`, **When** validated, **Then** API returns HTTP `422` `PAYMENT_PROOF_REQUIRED`.
  2. **Given** a duplicate `ReferenceNumber` already on a `Pending` or `Approved` proof, **When** submitted, **Then** API returns HTTP `409` `DUPLICATE_PAYMENT_REFERENCE`.
  3. **Given** valid proof is submitted, **When** Admin approves in the Manual Payments `DataTable`, **Then** `UserSubscription` activates immediately for 30 days and seller receives Push + Email confirmation.
  4. **Given** Admin rejects proof with a reason, **When** committed, **Then** `ManualPaymentProof.Status = Rejected` and seller receives the rejection reason.
- **Technical Tasks:**
  - [ ] API: `SubmitManualProof` + duplicate reference guard + Admin `Approve/Reject` + `/api/v1/admin/settings/payments`
  - [ ] Web: Seller manual transfer instructions (with SLA text) + proof upload; Admin Manual Payments `DataTable` & Payment Settings
  - [ ] Mobile: Manual transfer & proof upload screen

### `STORY-028`: Seller Subscription Quota & Analytics Dashboard + Expiration & Reminder Jobs
- **As a** seller
- **I want to** see my active plan, remaining listing slots, and views/phone/WhatsApp clicks per listing, and receive reminders before expiry
- **So that** I can track my ad performance and renew on time
- **Story Points:** 3
- **Labels:** `api`, `web`, `mobile`
- **Acceptance Criteria:**
  1. **Given** an authenticated seller calls `GET /api/v1/subscriptions/me`, **When** returned, **Then** response includes active plan (or Launch Promo), `usedSlots` (`Approved + PendingReview + NeedsRevision`), `maxSlots`, `endsAt`, and per-listing view/contact counts.
  2. **Given** a paid `Active` subscription is 3 days from `EndsAt` or reaches `EndsAt <= UtcNow`, **When** the Hangfire job runs, **Then** Push + Email reminders are sent, and on expiry `Status` becomes `Expired` while existing `Approved` listings stay live until their own `ExpiresAt` and quota reverts to `Starter` (1).
  3. **Given** a seller upgrades mid-cycle, **When** payment succeeds, **Then** the new plan activates immediately for a fresh 30-day cycle.
- **Technical Tasks:**
  - [ ] API: `GetMySubscription` + Hangfire subscription expiration job
  - [ ] Web & Mobile: "My Subscription & Analytics" screen
