# BRD-002: Jadded (جَدِّد) — Egyptian Home Goods Peer-to-Peer Marketplace

- **Document ID:** `BRD-002`
- **Status:** Approved
- **Owner:** Product Owner / Stakeholder (`@i-radi`)
- **Target Release:** MVP v1.0
- **Platforms:** `.NET 10 API` (`API/`), `PostgreSQL / Neon` (`db/`), `Next.js 16 Web` (`Web/`), `Expo React Native Mobile` (`Mobile/`)

---

## 1. Executive Summary & Problem Statement

### Problem Statement
Egyptian households frequently upgrade, replace, or relocate home appliances and household goods (refrigerators, washing machines, stoves, ACs, microwaves, furniture, carpets, curtains). Existing general classifieds platforms suffer from three acute problems:
1. **Lack of Hyper-Local Relevance:** Large/heavy household items require physical inspection and local transport; browsing listings across distant governorates wastes buyer and seller time.
2. **Low Condition Transparency:** Free-text descriptions ("حالته حلوة") hide defects, repair history, and real photos, causing high drop-off and wasted phone calls.
3. **Disguised Commercial Resellers & Spam:** Buyers seeking authentic peer-to-peer ("من بيت لبيت") deals are overwhelmed by undisclosed dealers, fake-low-price bait (e.g., 1 EGP listings), and unmoderated spam.

### Business Goal
Launch **Jadded (جَدِّد)** — *"جدّد بيتك.. من بيت لبيت"* — a focused, hyper-local Egyptian marketplace for used and repairable household goods that:
- Connects **Home Upgraders/Movers** with **Budget/Temporary Buyers** (students, relocating professionals, newlyweds) and **Maintenance Technicians/Refurbishers** (secondary market for repairable items).
- Enforces **structured condition transparency** and **location-first discovery** (same district → nearby districts/adjacent governorates within ~35–40 km).
- Monetizes sustainably via **monthly active-listing subscription tiers** with dual payment support (**Paymob/Kashier** online + **InstaPay/Vodafone Cash** manual proof verification) and an Admin **Launch Promo** feature flag.
- Allows **controlled geographic rollout** (starting with Greater Cairo) and **per-category dynamic moderation rules** driven from PostgreSQL without code deployments.

---

## 2. Brand Identity, Visual Design System & Full Codebase Rename

### 2.1 Brand Identity
- **Brand Name:** **Jadded** (Arabic: **جَدِّد**)
- **Tagline (AR):** «جدّد بيتك.. من بيت لبيت»
- **Tagline (EN):** "Upgrade your home, home to home"
- **Logo Mark:** Minimalist geometric house silhouette integrated inside a circular refresh arrow with a Warm Amber spark accent.

### 2.2 Color Palette & Typography
| Token | Role | Light Mode | Dark Mode |
| --- | --- | --- | --- |
| `primary` | Brand actions, CTAs, active tabs | Emerald Teal `#0D9488` | `#14B8A6` |
| `secondary` / `ink` | Headings, high-contrast text | Midnight Slate `#0F172A` | `#F8FAFC` |
| `accent` | Featured badges, Pro tiers, condition highlights | Warm Amber `#F59E0B` | `#FBBF24` |
| `surface` / `background` | App background | Soft Cloud `#F8FAFC` | `#0B1120` |
| `card` | Listing cards & panels | Pure White `#FFFFFF` | `#111827` |

- **Typography:** `IBM Plex Sans Arabic` (Arabic — default language, RTL) + `Inter` (English — LTR).
- **Currency:** `EGP` (ج.م).

### 2.3 Full Codebase Rename (`EPIC-00`)
Per stakeholder decision, the entire boilerplate codebase (while keeping the Git repository name unchanged) must be renamed to **Jadded**:
- **`.NET 10` (`API/`):** Rename the legacy starter solution (`*.slnx`) → `Jadded.slnx`, all `.csproj` files (`Jadded.Api`, `Jadded.Application`, `Jadded.Domain`, `Jadded.Infrastructure`, `Jadded.Persistence`, `Jadded.BackgroundJobs`, `Jadded.Tests`), all C# namespaces (`Jadded.*`), `Dockerfile`, `appsettings*.json`, and `docs/swagger/`.
- **`Next.js 16` (`Web/`):** Update `Web/src/config/brand.ts`, `Web/src/app/globals.css`, `package.json`, metadata/titles, default locale to `ar` (`dir="rtl"`), and Jadded SVG/icon assets.
- **`Expo` (`Mobile/`):** Update `Mobile/app.config.js` (app name, slug, bundleId/package `com.jadded.app`), `Mobile/lib/theme.ts`, EN/AR i18n strings, and app icon/splash assets.
- **CI/CD & Docs:** Update `.github/workflows/ci.yml`, `production-cd.yml`, `deploy-mobile-eas.yml` project/solution references.

---

## 3. Scope

### 3.1 In Scope (MVP v1.0)
1. **Full Codebase Rename & Jadded Design System** across API, Web, Mobile, and CI/CD.
2. **Authentication, Profiles & Account Types:**
   - **Primary / Default Authentication (Google & Apple):** **Google Sign-In** (Web + Mobile) and **Sign in with Apple** (iOS Mobile, mandatory under App Store Guideline 4.8) are the primary/default sign-in and registration options, leveraging existing boilerplate JWKS verification (`IExternalIdentityVerifier`), JWT + refresh token rotation, and HttpOnly Web BFF cookies.
     - **Verified-Email Account Linking:** External logins are persisted in `user_external_logins`; auto-linking to an existing email account occurs **only** when the provider token reports `email_verified = true` (Apple Private Relay addresses and first-time `fullName` are supported). Verified social logins automatically mark `IsEmailVerified = true` (skipping Email OTP), clear any unverified `PasswordHash` if linking to an unverified Email+Password account, and strictly receive `role = 'User'` (`Admin` accounts are blocked from social login with `403 SOCIAL_LOGIN_NOT_ALLOWED_FOR_ADMIN`). `DELETE /api/auth/me` soft-deletes `user_external_logins` and `otp_codes` to enable clean social re-signup.
     - **Phone Onboarding Gate:** Social sign-in users without a saved `PhoneNumber` receive `requiresProfileCompletion = true` and are redirected to `/complete-profile` with a "Skip for now / تخطي الآن" option so buyers can browse/favorite immediately, while creating a listing or upgrading to Merchant requires completing their Egyptian mobile/WhatsApp number + `AccountType` (`403 PROFILE_PHONE_REQUIRED` until completed).
   - **Secondary Email + Password Registration (Always-On Email OTP — No Feature Flag):** Users registering via Email + Password must confirm a 6-digit **Email OTP** sent via the existing Dual Email service (`Resend` / `SMTP`, stored SHA-256 hashed in `otp_codes`, 10-min TTL, max 5 attempts, 60s resend cooldown, max 5 resends/hour) before login/token issuance. Email OTP is always required for email/password signups and has no disable flag. Re-registering an unverified Email+Password account refreshes the pending account and sends a new OTP (respecting cooldown); `login` returns `403 EMAIL_VERIFICATION_REQUIRED` without auto-sending OTP; `BootstrapAdminSeeder` sets `IsEmailVerified = true`.
   - **Mandatory Seller Contact Phone / WhatsApp number** on profile.
   - **DB Feature-Flagged Meta WhatsApp OTP (Zero SMS OTP):** Jadded **never uses SMS OTP**. Any phone or business OTP verification (e.g., before first listing via `Auth.RequireWhatsAppOtpOnFirstListing = false` in `feature_flags`, or future business flows) is sent exclusively via **Meta WhatsApp (`IWhatsappGateway`)** and toggled via DB Feature Flags without redeploying.
   - **Account Types:** `Individual` ("فرد — من بيت لبيت") vs `Merchant` ("تاجر / معرض مستعمل"). Merchants submit showroom details for an Admin-approved **Verified Merchant** badge (`تاجر موثّق`). Admins can forcefully reclassify disguised commercial accounts from `Individual` to `Merchant`.
   - **Account Governance:** Admin can ban (mandatory reason, sends localized email via `IEmailSender`) or unban (optional note) non-Admin users; banning immediately hides all active listings (Sprint 4+) and revokes active refresh/access tokens (`403 USER_BANNED`). Timed suspensions and warning counters are deferred to Phase 2. Banning self or any `Admin` is blocked (`400 CANNOT_BAN_ADMIN`). Demoting an `Admin` to `User` immediately revokes refresh tokens and invalidates cached access tokens.
3. **Egypt Geo Catalog & Controlled Phased Rollout:**
   - Seed all 27 Egyptian governorates and major districts with central `Latitude` / `Longitude` and `IsActive` flags.
   - **Phased Marketing Rollout:**
     - **Phase 1 (Launch):** **Alexandria (`الإسكندرية`)** with all ~30 neighborhoods (`IsActive = true`).
     - **Phase 2:** **Greater Cairo** (Cairo, Giza, Qalyubia) → **Phase 3:** **Delta** → **Phase 4:** **Upper Egypt, Sinai, Canal & Red Sea** (all start `IsActive = false` and toggle live from the Admin Portal without redeploying).
   - **Coming Soon & Geo Waitlist (`geo_waitlist`):** Public geo catalog returns all 27 governorates (active first with `متاح الآن`, inactive below with `قريباً`). Selecting an inactive governorate/district shows a friendly Coming Soon card with a **"بلّغني لما نفتح" (Notify Me)** signup (`POST /api/v1/geo/waitlist`) plus a CTA to browse live Alexandria listings. Admin Portal displays waitlist demand counts per governorate.
4. **Hyper-Local Smart Proximity Discovery & Zero-Friction Landing:**
   - **Zero-Friction Guest Landing:** First-time visitors (including marketing campaign traffic) default automatically to **Alexandria (`الإسكندرية`, `Full Governorate`)** with zero blocking popups so they see live listings immediately and can refine their neighborhood in one tap.
   - Default feed orders listings by **Haversine distance (km)** from the buyer's selected district (exact district first, then nearby neighborhoods).
   - Distant governorates are excluded by default; buyers can adjust coastal-friendly radius presets: **`Same District (0 km)`**, **`10 km`**, **`25 km`**, **`Full Governorate`** (default for guests/launch).
   - Buyers have a prominent toggle/filter: **`Individuals Only (من بيت لبيت)`** vs **`All Sellers`**.
5. **Multi-Category Home Goods Catalog:**
   - Hierarchical categories: Large Appliances, Small Appliances, Furniture, Carpets & Rugs, Curtains & Decor, Kitchen & Home.
   - Category-specific structured attributes stored cleanly (e.g., `Brand`, `ApproximateAgeYears`, `RepairedBefore` for appliances; `Dimensions`, `Material` for furniture/carpets).
6. **Structured Condition Card & Media Transparency:**
   - 4 fixed condition grades:
     1. `LikeNew` — ممتازة (كسر زيرو)
     2. `GoodWorking` — جيدة وشغالة
     3. `WorkingWithNotes` — شغالة بملاحظات *(makes `DefectDescription` mandatory)*
     4. `NeedsMaintenance` — تحتاج صيانة أو قطع غيار
   - **Photos:** Minimum **3** real photos, maximum **8** photos uploaded to **Cloudflare R2** (S3/Local fallback in dev).
   - **Pricing:** Fixed `PriceEgp` + `IsNegotiable` boolean toggle.
7. **Dynamic Per-Category Moderation & Anti-Fraud Engine (DB-Driven):**
   - **First-Listing Rule:** Every newly registered user's first listing **always** enters Admin Pre-Moderation (`PendingReview`) regardless of price.
   - **Per-Category Rules & Seed Tree (6 Parent / 37 Subcategories):** `MinAllowedPriceEgp` (blocks fake-low-price bait), `AutoApproveMaxPriceEgp` (listings `<=` threshold auto-approve for established users; above threshold require Admin Pre-Moderation; `0` means no auto-approve; `0 < AutoApproveMaxPriceEgp < MinAllowedPriceEgp` is rejected with `422 INVALID_CATEGORY_PRICE_RANGE`), `ForceAdminReview` boolean override. Hierarchy is strictly 2 levels (`422 CATEGORY_DEPTH_EXCEEDED`), and deactivation uses `IsActive = false` (`409 CATEGORY_HAS_ACTIVE_CHILDREN` if parent has active children).
     - **`NeedsMaintenance` Price Floor Exception:** When `Condition == NeedsMaintenance`, listings are permitted down to `30%` of the category's `MinAllowedPriceEgp` (with a `250 EGP` absolute floor for Large Appliances) so sellers offering broken items to technicians are not blocked.
   - **Moderation State Machine:** `Draft` → `PendingReview` → `NeedsRevision` (Admin attaches structured comment; seller edits & resubmits in place) → `Approved` (Active) / `Rejected` / `Sold` / `Expired` / `SuspendedByReports`.
   - **Abuse Reporting & Auto-Hide:** Authenticated buyers can report listings (`FakePrice`, `MisleadingCondition`, `DisguisedMerchant`, `AlreadySold`, `Scam`, `Inappropriate`). Configurable `Moderation.AutoHideReportThreshold` (default `3`) auto-suspends the listing to `SuspendedByReports` for Admin review.
8. **Direct Contact & Anti-Scam Safety Banner (MVP):**
   - Phone number & pre-filled WhatsApp deep-link (`wa.me/20...`) revealed **only to authenticated users**, with a mandatory Safety Tip Banner (*«جَدِّد منصة تواصل فقط — عاين وجرّب الجهاز بنفسك قبل الدفع، ولا تحوّل أي عربون قبل المعاينة»*).
   - Records `PhoneClick` and `WhatsAppClick` analytics events per listing for seller insights.
9. **Favorites, Sharing & Store Compliance (MVP):**
   - Authenticated buyers can save/remove listings to **Favorites (`❤️`)** and share via native share / WhatsApp / copy link with OpenGraph preview tags.
   - **App Store / Google Play Compliance:** Self-service **`Delete My Account`** (Web + Mobile + public web deletion URL) performing soft-delete/anonymization, hiding active listings, and revoking tokens, plus static AR/EN `Terms`, `Privacy Policy`, and `Safety Tips` pages.
10. **Subscription Plans, Quota, Boosts & Dual Payments:**
   - Quota enforces combined count of **`Active` (`Approved`) + `PendingReview` + `NeedsRevision`** listings:
     - **بداية (`Starter` — Free):** 1 listing, 30-day duration, `0 EGP/mo`.
     - **توضيب (`Home Refresh`):** 5 listings, 45-day duration, view & contact click stats, seed `150 EGP/mo`.
     - **عِزال (`Full Move`):** 20 listings, 45-day duration, **2 monthly Boosts (each pins listing with gold `مميز` badge for 7 days within buyer's active geo scope)**, priority moderation, seed `450 EGP/mo`. Seed `Subscriptions.SingleBoostPriceEgp = 50` in DB for future standalone Boost purchase.
     - **سوبر بيت (`Pro Unlimited`):** Unlimited listings, priority placement at top of results **strictly within buyer's active geo scope** (ranked alongside Boosted listings by ascending km), verified pro badge, highest moderation priority, full analytics, seed `1,200 EGP/mo`.
   - **Expiry & Mid-Cycle Upgrade Policy:** Push + Email reminders sent 3 days before expiry and on expiry day; expired subscriptions keep existing `Approved` listings live until their own `ExpiresAt` while reverting quota to `Starter` (1), blocking new creations until renewed or within quota; mid-cycle upgrades activate immediately for a fresh 30-day cycle.
   - **Launch Promo Feature Flag:** `Subscriptions.LaunchPromoEnabled` + `Subscriptions.LaunchPromoPlanCode` + `Subscriptions.LaunchPromoEndsAt` configurable in Admin Portal.
   - **Dual Payment:**
     - **Online:** Paymob / Kashier checkout with signed webhook auto-activation.
     - **Manual:** InstaPay / Vodafone Cash transfer reference + screenshot proof uploaded to R2 (duplicate reference numbers blocked with `409 DUPLICATE_PAYMENT_REFERENCE`), with Admin-configurable receiver details (`Payment.InstaPayAddress`, `Payment.InstaPayBeneficiary`, `Payment.VodafoneCashNumber`, `Payment.ManualReviewSlaTextAr/En` = "2–12 hours") → Admin Payment Verification Queue (`Approve` activates subscription immediately; `Reject` with reason notifies user).
11. **Admin Portal & RBAC Governance (`Web/` Only in MVP):**
    - **Single Web Application (`Web/`):** Admin Portal lives exclusively inside the single Next.js `Web/` application under the `/admin/*` Route Group (`(admin)`), sharing the same Cloud Run deployment, BFF HttpOnly cookies, API client, and `DataTable<TData>` components alongside the public marketplace (`(marketplace)`). `Mobile/` is strictly buyer/seller-only in MVP (boilerplate `Mobile/app/(admin)` excluded from MVP navigation/features).
    - **Shared `/login` & No Public Admin Signup:** Public registration (`/register` on Web & Mobile) strictly enforces `role = 'User'` server-side (`users.role DEFAULT 'User'`). Admins have no public signup; they authenticate via `/login` and receive JWT `role = 'Admin'`, revealing the Admin Portal navigation entry and granting `/admin/*` access.
    - **Double-Layer Protection:** (1) Next.js server/layout/proxy guard redirects non-Admin users away from `/admin/*`; (2) `.NET` API enforces `[Authorize(Roles = "Admin")]` on all `/api/v1/admin/*` endpoints (`403 Forbidden` for `User` tokens).
    - **Bootstrap Super Admin & Role Management:** First Admin is seeded idempotently at API startup via runtime environment secrets (`BootstrapAdmin__Email`, `BootstrapAdmin__Password` — never hardcoded in source). Existing Admins can promote or demote registered users via `POST /api/v1/admin/users/{id}/role` in `/admin/users` (guarded against self-demotion and demoting the last remaining Admin, with audit logging).
    - Built with shared `DataTable<TData>` for: Moderation Queue, Manual Payment Proofs & Payment Settings, Subscription Plans & Launch Promo Flags, Category & Pricing Rules, Governorate/District `IsActive` Flags, Users / Merchant Verification / Role Assignment / Bans, and Abuse Reports.

### 3.2 Out of Scope (Phase 2 Backlog)
- In-app real-time chat messaging.
- Online buyer-seller escrow / checkout / platform-handled cash collection.
- Platform-managed moving, shipping, or heavy-appliance delivery logistics.
- On-site technician inspection booking service.
- AI photo-to-description and fair-price estimation (OpenRouter).
- Post-transaction buyer/seller ratings and reviews.
- SMS OTP verification (Jadded uses always-on Email OTP for email/password registration and DB feature-flagged Meta WhatsApp OTP for phone/business verification).

---

## 4. User Personas & Roles

| Persona | Role / Access | Primary Goals |
| --- | --- | --- |
| **Guest Visitor** | Unauthenticated | Browse active geo listings, search/filter by category & condition; prompted to sign in to reveal phone/WhatsApp or post listings. |
| **Individual User (Seller / Buyer)** | `User` (`AccountType = Individual`) | Sell unused/upgraded household items cleanly; buy affordable items nearby from real homes using the "Individuals Only" filter. |
| **Verified Merchant / Showroom** | `User` (`AccountType = Merchant`) | Manage higher-volume used-goods inventory via `عِزال` or `سوبر بيت` plans with transparent `تاجر موثّق` badge. |
| **Technician / Refurbisher** | `User` (Buyer) | Filter by `NeedsMaintenance` ("تحتاج صيانة أو قطع غيار") within nearby districts to source repairable appliances and spare parts. |
| **Platform Admin** | `Admin` | Moderate flagged/high-value listings (`Approve` / `Needs Revision` / `Reject`), verify InstaPay/Vodafone Cash proofs, manage geo rollout & category rules, verify/ban accounts, resolve abuse reports. |

---

## 5. Functional Requirements

| ID | Requirement | Priority | Platform |
| --- | --- | --- | --- |
| `FR-01` | Rename solution, C# namespaces, Web/Mobile brand tokens, logos, and CI/CD workflows to `Jadded` (`جَدِّد`) | Must | API, Web, Mobile, DevOps |
| `FR-02` | Set Arabic (`ar`, RTL) as default language with full EN (`ltr`) toggle and Jest i18n key parity | Must | Web, Mobile |
| `FR-03` | Extend user profile with `PhoneNumber`, `AccountType` (`Individual`/`Merchant`), `ShowroomName`, `IsVerifiedMerchant`, `IsBanned`, `BanReason` | Must | DB, API, Web, Mobile |
| `FR-04` | Support DB-driven Feature Flag (`Auth.RequireWhatsAppOtpOnFirstListing`) to require Meta WhatsApp OTP before first listing or sensitive business flows (no SMS OTP) | Should | DB, API, Web, Mobile |
| `FR-05` | Allow Merchants to request verification badge and Admins to approve verification or force-convert Individual → Merchant | Must | API, Web, Mobile |
| `FR-06` | Allow Admin to suspend/ban users with reason, immediately hiding active listings and revoking tokens | Must | API, Web |
| `FR-07` | Seed all 27 Egyptian Governorates and major Districts with `Latitude`, `Longitude`, `IsActive` (**Alexandria active initially with ~30 neighborhoods**; Greater Cairo, Delta, Upper Egypt, Sinai/Canal/Red Sea seeded `IsActive = false`) | Must | DB, API |
| `FR-08` | Admin DataTable to toggle Governorate and District `IsActive` status live without redeployment and view `geo_waitlist` demand counts per governorate | Must | API, Web |
| `FR-09` | Default guests to Alexandria (`Full Governorate`) and order public listings by Haversine distance (km) with radius presets (`0`, `10`, `25`, `Full Governorate`); show Coming Soon + Notify-Me waitlist for inactive areas | Must | DB, API, Web, Mobile |
| `FR-10` | Seed hierarchical Home Goods Categories with dynamic attribute schemas and per-category moderation rules | Must | DB, API |
| `FR-11` | Admin DataTable to CRUD Categories, `MinAllowedPriceEgp`, `AutoApproveMaxPriceEgp`, and `ForceAdminReview` | Must | API, Web |
| `FR-12` | Upload 3–8 listing photos to Cloudflare R2 (S3/Local dev fallback) with MIME/size validation | Must | API, Web, Mobile |
| `FR-13` | Create listing with Structured Condition Card (`LikeNew`, `GoodWorking`, `WorkingWithNotes` + mandatory defect note, `NeedsMaintenance`) and category attributes | Must | API, Web, Mobile |
| `FR-14` | Enforce subscription quota against `Approved + PendingReview + NeedsRevision` listings combined | Must | API |
| `FR-15` | Evaluate listing submission: block below `MinAllowedPriceEgp`; force `PendingReview` on user's 1st listing or above `AutoApproveMaxPriceEgp` or `ForceAdminReview`; otherwise `Approved` | Must | API |
| `FR-16` | Admin Moderation Queue (`PendingReview` / `NeedsRevision`) supporting `Approve`, `NeedsRevision` (mandatory comment), and `Reject` (mandatory reason) | Must | API, Web |
| `FR-17` | Allow sellers to edit and resubmit `NeedsRevision` listings without consuming extra quota, and mark listings `Sold` or soft-delete | Must | API, Web, Mobile |
| `FR-18` | Background job (Hangfire) to expire listings past plan duration (`Approved` → `Expired`) and notify sellers | Should | API (BackgroundJobs) |
| `FR-19` | Public discovery feed & search with filters: `IndividualsOnly`, `Category`, `Condition`, `Min/Max Price`, `RadiusKm` (`0`, `10`, `25`, `Governorate`) | Must | API, Web, Mobile |
| `FR-20` | Scope `سوبر بيت` (`Pro Unlimited`) priority placement strictly within the buyer's active geo filter/radius | Must | API |
| `FR-21` | Reveal seller Phone & pre-filled WhatsApp link only to authenticated users and track `PhoneClick` / `WhatsAppClick` events | Must | API, Web, Mobile |
| `FR-22` | Allow authenticated buyers to report listings; auto-hide to `SuspendedByReports` when distinct reports reach `Moderation.AutoHideReportThreshold` | Must | API, Web, Mobile |
| `FR-23` | Admin Abuse Reports Queue to dismiss reports (restore listing) or uphold (reject listing / ban seller) | Must | API, Web |
| `FR-24` | Seed 4 subscription plans (`بداية`, `توضيب`, `عِزال`, `سوبر بيت`) and Admin CRUD for plan pricing, quotas, and durations | Must | DB, API, Web |
| `FR-25` | Support DB-driven Launch Promo Feature Flag granting promotional tier access during early launch | Should | DB, API, Web, Mobile |
| `FR-26` | Online subscription checkout via Paymob / Kashier with idempotent signed webhook activation | Must | API, Web, Mobile |
| `FR-27` | Manual subscription payment via InstaPay / Vodafone Cash (reference + R2 screenshot proof) with Admin Approval/Rejection Queue | Must | API, Web, Mobile |
| `FR-28` | Seller Subscription & Listing Analytics view (views, phone clicks, WhatsApp clicks, remaining quota) | Should | API, Web, Mobile |
| `FR-29` | Background job to expire ended paid subscriptions and downgrade user quota to `Starter` | Must | API (BackgroundJobs) |
| `FR-30` | Send in-app/email/push notifications per Notifications Matrix (moderation, payment, expiry, verification/ban) | Should | API |
| `FR-31` | Allow authenticated users to favorite/unfavorite listings and share listings with OpenGraph preview | Should | DB, API, Web, Mobile |
| `FR-32` | Provide self-service `Delete My Account` (Web, Mobile, public web URL), Safety Tip Banner, and AR/EN Terms & Privacy pages | Must | API, Web, Mobile |
| `FR-33` | Primary/default Google (Web & Mobile) and Apple (iOS) Social Sign-In + always-on Email OTP verification for Email/Password registration | Must | DB, API, Web, Mobile |

### 5.1 Seed Category Tree & Moderation Thresholds (Configurable in Admin Portal)
| Parent Category | Subcategories (37 total) | `MinAllowedPriceEgp` | `AutoApproveMaxPriceEgp` | Custom Attributes |
| --- | --- | --- | --- | --- |
| **1. أجهزة كهربائية كبيرة** (Large Appliances) | ثلاجات، ديب فريزر، غسالات ملابس، غسالات أطباق، بوتاجازات، أفران بلت إن، تكييفات، سخانات (غاز/كهرباء)، شاشات وتلفزيونات | `1,500` (سخانات/شاشات: `800`) | `3,000` | `Brand` (req), `ApproxAgeYears`, `RepairedBefore`, plus subtype (`HP` & `CoolHeat` for AC; `Capacity` for fridge/washer; `Inches` for TV) |
| **2. أجهزة كهربائية صغيرة** (Small Appliances) | ميكروويف، مكانس، مراوح، دفايات، خلاطات وكبّة، كاتل وماكينات قهوة، مكواة، إير فراير | `150` | `1,500` | `Brand`, `ApproxAgeYears`, `RepairedBefore` |
| **3. أثاث وعفش** (Furniture) | غرف نوم، سراير ومراتب، دواليب، أنتريهات وركن وكنب، سفرة وكراسي، ترابيزات ومكاتب، نيش ومكتبات، جزامات | `1,000` (كراسي/ترابيزات/جزامات: `250`) | `2,500` | `Material` (opt), `ApproxDimensions`, `PieceCount` |
| **4. سجاد ومفروشات** (Carpets & Furnishings) | سجاد وموكيت، مشايات، ستاير وبراقع، بطاطين وألحفة | `150` | `1,500` | `ApproxSize` (req for carpets) |
| **5. مطبخ وأدوات منزلية** (Kitchen & Homeware) | أطقم حلل، أطقم سفرة وصيني، فلاتر مياه، كولدير/مبرد مياه | `150` | `1,500` | `BrandOrMaterial`, `PieceCount` |
| **6. ديكور وإضاءة ومنوعات** (Decor & Lighting) | نجف وأباجورات، مرايات، ساعات وبراويز، مستلزمات بلكونة وحمام | `100` | `1,000` | `Type`, `ApproxDimensions` (opt) |

> **Note:** When `Condition == NeedsMaintenance`, the minimum allowed price drops to `30%` of the category's `MinAllowedPriceEgp` (with a `250 EGP` floor for Large Appliances).

### 5.2 Notifications Matrix
| Event | In-App | Expo Push | Email |
| --- | :---: | :---: | :---: |
| Listing `Approved` | `STORY-065` | Yes | Yes |
| Listing `NeedsRevision` (with Admin note) | Yes | Yes | Yes |
| Listing `Rejected` or `SuspendedByReports` | Yes | Yes | Yes |
| Listing expiring in 3 days / `Expired` | `STORY-065` | Yes | Yes |
| Manual (`InstaPay`/`Vodafone Cash`) or Online payment approved/rejected | Yes | Yes | Yes |
| Subscription expiring in 3 days / `Expired` | Yes | Yes | Yes |
| Merchant verified (`تاجر موثّق`) or Account banned | Yes | Yes | Yes |
| Listing taken down by Admin / restored after reports or unban (Sprint 8) | `STORY-065` | Yes | Yes |

> Sprint 8 (R11, R23): listing events send push **and** email in the recipient's stored language. The in-app inbox arrives with `STORY-065`; until then "In-App" is not delivered for any row.

---

## 6. Data Model & API Contract Impact

### 6.1 Key PostgreSQL Entities (`db/migrations/` & `Jadded.Domain`)
- **`users` (extended):** `PhoneNumber`, `IsEmailVerified`, `IsPhoneVerified`, `AccountType` (`Individual`|`Merchant`), `ShowroomName`, `IsVerifiedMerchant`, `MerchantVerifiedAt`, `IsBanned`, `BanReason`, `BannedAt`.
- **`user_external_logins`:** `Id`, `UserId` (FK -> `users.id`), `Provider` (`google`|`apple`), `ProviderSubject`, `ProviderEmail`, `CreatedAt`, `UpdatedAt`, `IsDeleted`, `DeletedAt`, `DeletedBy` (partial unique index on `(Provider, ProviderSubject) WHERE is_deleted = false`).
- **`otp_codes`:** `Id`, `UserId`, `Channel` (`email`|`whatsapp`), `Target`, `Purpose` (`register_email`|`verify_phone_whatsapp`), `CodeHash`, `ExpiresAt`, `AttemptCount`, `ConsumedAt`, `CreatedAt`, `UpdatedAt`, `IsDeleted`, `DeletedAt`, `DeletedBy`.
- **`governorates`:** `Id`, `NameAr`, `NameEn`, `Slug`, `Latitude`, `Longitude`, `IsActive`, `DisplayOrder`.
- **`districts`:** `Id`, `GovernorateId`, `NameAr`, `NameEn`, `Slug`, `Latitude`, `Longitude`, `IsActive`.
- **`geo_waitlist`:** `Id`, `GovernorateId` (FK -> `governorates.id`), `DistrictId` (nullable FK -> `districts.id`), `UserId` (nullable FK -> `users.id`), `Email`, `PhoneNumber`, `CreatedAt`, `UpdatedAt`, `IsDeleted`, `DeletedAt`, `DeletedBy`.
- **`categories`:** `Id`, `ParentId`, `NameAr`, `NameEn`, `Slug`, `Icon`, `AttributeSchemaJson`, `MinAllowedPriceEgp`, `AutoApproveMaxPriceEgp`, `ForceAdminReview`, `IsActive`, `DisplayOrder`.
- **`listings`:** `Id`, `SellerId`, `CategoryId`, `DistrictId`, `Title`, `Description`, `Condition` (`LikeNew`|`GoodWorking`|`WorkingWithNotes`|`NeedsMaintenance`), `DefectDescription`, `AttributesJson`, `PriceEgp`, `IsNegotiable`, `Status` (`Draft`|`PendingReview`|`NeedsRevision`|`Approved`|`Rejected`|`Sold`|`Expired`|`SuspendedByReports`), `ModerationNote`, `IsFeatured`, `FeaturedUntil`, `ViewCount`, `PhoneClickCount`, `WhatsAppClickCount`, `ExpiresAt`, `CreatedAt`, `UpdatedAt`.
- **`listing_photos`:** `Id`, `ListingId`, `StorageKey`, `Url`, `DisplayOrder`, `IsPrimary`.
- **`listing_reports`:** `Id`, `ListingId`, `ReporterId`, `Reason`, `Details`, `Status` (`Open`|`Dismissed`|`Upheld`), `ReviewedByAdminId`, `CreatedAt`.
- **`listing_favorites`:** `UserId`, `ListingId`, `CreatedAt` (composite PK `(UserId, ListingId)`).
- **`subscription_plans`:** `Id`, `Code` (`starter`|`home_refresh`|`full_move`|`pro_unlimited`), `NameAr`, `NameEn`, `MaxActiveListings` (`null` = unlimited), `ListingDurationDays`, `MonthlyPriceEgp`, `PriorityWeight`, `FeaturedBoostsPerMonth`, `IsActive`.
- **`user_subscriptions`:** `Id`, `UserId`, `PlanId`, `Status` (`PendingPayment`|`Active`|`Expired`|`Cancelled`), `StartsAt`, `EndsAt`, `PaymentMethod` (`Free`|`Paymob`|`Kashier`|`InstaPay`|`VodafoneCash`), `ExternalTransactionId`.
- **`manual_payment_proofs`:** `Id`, `UserId`, `SubscriptionId`, `PlanId`, `Method` (`InstaPay`|`VodafoneCash`), `AmountEgp`, `ReferenceNumber` (unique per non-rejected proof), `ScreenshotUrl`, `Status` (`Pending`|`Approved`|`Rejected`), `AdminNote`, `ReviewedByAdminId`, `ReviewedAt`.
- **`feature_flags`:** `Key`, `Value`, `Description`, `UpdatedAt` (stores `Auth.RequireWhatsAppOtpOnFirstListing`, `Moderation.AutoHideReportThreshold`, `Subscriptions.LaunchPromoEnabled`, `Subscriptions.LaunchPromoPlanCode`, `Subscriptions.SingleBoostPriceEgp`, `Payment.InstaPayAddress`, `Payment.InstaPayBeneficiary`, `Payment.VodafoneCashNumber`, `Payment.ManualReviewSlaTextAr/En`, etc.).

### 6.2 API Endpoints & Standardized Error Codes
- **Auth & Compliance:** `POST /api/v1/auth/oauth/google` (Google ID token sign-in/linking), `POST /api/v1/auth/oauth/apple` (Apple ID token sign-in/linking), `POST /api/v1/auth/email-otp/verify`, `POST /api/v1/auth/email-otp/resend`, `POST /api/v1/auth/whatsapp-otp/send`, `POST /api/v1/auth/whatsapp-otp/verify`, `DELETE /api/v1/auth/me` (self-service account deletion/anonymization).
- **Public / Buyer:** `GET /api/v1/geo/catalog` (all 27 governorates/districts with `isActive` flag, active first), `GET /api/v1/geo/active`, `POST /api/v1/geo/waitlist` (Notify-Me capture for inactive areas), `GET /api/v1/categories`, `GET /api/v1/listings` (proximity + filters), `GET /api/v1/listings/{id}`, `POST /api/v1/listings/{id}/contact-reveal` (auth required), `POST /api/v1/listings/{id}/reports` (auth required), `GET /api/v1/favorites`, `POST /api/v1/favorites/{listingId}`, `DELETE /api/v1/favorites/{listingId}`.
- **Seller:** `POST /api/v1/listings/media` (R2 upload), `POST /api/v1/listings` (supports `Idempotency-Key`), `PUT /api/v1/listings/{id}`, `POST /api/v1/listings/{id}/resubmit`, `POST /api/v1/listings/{id}/mark-sold`, `POST /api/v1/listings/{id}/boost`, `DELETE /api/v1/listings/{id}`, `GET /api/v1/listings/mine`.
- **Subscriptions & Payments:** `GET /api/v1/subscriptions/plans`, `GET /api/v1/subscriptions/me`, `POST /api/v1/subscriptions/checkout` (Paymob/Kashier), `POST /api/v1/subscriptions/manual-proof` (InstaPay/Vodafone Cash), `POST /api/v1/webhooks/payments/{provider}`.
- **Admin (`/api/v1/admin/...`, `Admin` role required):** `geo/governorates`, `geo/districts`, `categories`, `listings/moderation`, `reports`, `users`, `payments/manual`, `settings/payments`, `subscriptions/plans`, `feature-flags`.

| Error Code | HTTP | Trigger |
| --- | --- | --- |
| `LISTING_QUOTA_EXCEEDED` | `403` | Seller's `Approved + PendingReview + NeedsRevision` count >= active plan limit |
| `CATEGORY_PRICE_BELOW_MINIMUM` | `422` | `PriceEgp < Category.MinAllowedPriceEgp` |
| `DEFECT_DESCRIPTION_REQUIRED` | `422` | `Condition == WorkingWithNotes` and `DefectDescription` is empty |
| `LISTING_MIN_PHOTOS_REQUIRED` | `422` | Fewer than 3 or more than 8 photos attached |
| `GEO_AREA_INACTIVE` | `422` | Selected district or its governorate has `IsActive == false` |
| `PHONE_VERIFICATION_REQUIRED` | `403` | `Auth.RequireWhatsAppOtpOnFirstListing == true` and `User.IsPhoneVerified == false` (WhatsApp OTP required) |
| `EMAIL_VERIFICATION_REQUIRED` | `403` | Email/password user attempts to login before confirming Email OTP |
| `OTP_INVALID_OR_EXPIRED` | `400` | Submitted Email or WhatsApp OTP code is wrong, expired, or exceeded max attempts |
| `OTP_RATE_LIMITED` | `429` | OTP send/resend requested before cooldown expires or exceeds rate limit |
| `USER_BANNED` | `403` | User is banned/suspended (login, refresh, or mutation) |
| `CONTACT_AUTH_REQUIRED` | `401` | Unauthenticated user attempts to reveal seller phone/WhatsApp |
| `PAYMENT_PROOF_REQUIRED` | `422` | Manual payment submitted without reference number or screenshot |
| `LISTING_NOT_RESUBMITTABLE` | `409` | Seller tries to resubmit a listing not in `NeedsRevision` state |
| `DUPLICATE_REPORT` | `409` | Same user reports the same listing more than once |
| `DUPLICATE_PAYMENT_REFERENCE` | `409` | Manual payment `ReferenceNumber` already exists on a pending or approved proof |
| `OAUTH_TOKEN_INVALID` | `401` | Google or Apple ID token failed JWKS signature, issuer, audience, or expiry validation |
| `OAUTH_PROVIDER_UNCONFIGURED` | `503` | Requested OAuth provider has no configured Client IDs in runtime configuration |
| `OAUTH_EMAIL_UNVERIFIED` | `403` | Unlinked/new social sign-in whose provider token lacks a verified email |
| `SOCIAL_LOGIN_NOT_ALLOWED_FOR_ADMIN` | `403` | Social sign-in attempted for an account with `role = 'Admin'` |
| `PROFILE_PHONE_REQUIRED` | `403` | Social-login user without a phone number attempts to create a listing or upgrade to Merchant before completing profile |
| `CANNOT_BAN_ADMIN` | `400` | Admin attempts to ban self or another `Admin` account |
| `SELF_ROLE_CHANGE_NOT_ALLOWED` | `400` | Admin attempts to promote/demote their own account |
| `LAST_ADMIN_PROTECTED` | `409` | Admin attempts to demote the last active non-banned `Admin` |
| `GOVERNORATE_NOT_FOUND` | `404` | Requested governorate ID does not exist |
| `DISTRICT_NOT_FOUND` | `404` | Requested district ID does not exist (or does not belong to specified governorate) |
| `GEO_AREA_ALREADY_ACTIVE` | `422` | Waitlist signup targets an already-active governorate or district |
| `LAST_ACTIVE_GOVERNORATE_PROTECTED` | `409` | Admin attempts to disable the last remaining active governorate |
| `CATEGORY_NOT_FOUND` | `404` | Requested category or parent category ID does not exist |
| `CATEGORY_SLUG_DUPLICATE` | `409` | Category slug already exists among non-deleted categories |
| `CATEGORY_DEPTH_EXCEEDED` | `422` | Category hierarchy exceeds 2 levels (Parent -> Subcategory only) |
| `INVALID_CATEGORY_PRICE_RANGE` | `422` | `AutoApproveMaxPriceEgp > 0` and `< MinAllowedPriceEgp` |
| `CATEGORY_HAS_ACTIVE_CHILDREN` | `409` | Admin attempts to deactivate a parent category that still has active subcategories |
| `FILE_TOO_LARGE` | `422` | Uploaded listing photo is empty or exceeds 5 MB |
| `INVALID_FILE_TYPE` | `422` | Uploaded file magic bytes are not JPEG/PNG/WebP or storage key is not owned by caller |
| `CATEGORY_LEAF_REQUIRED` | `422` | Listing targets a parent category instead of a leaf subcategory |
| `CATEGORY_INACTIVE` | `422` | Listing targets an inactive category or inactive parent category |
| `LISTING_ATTRIBUTES_INVALID` | `422` | Listing `AttributesJson` fails validation against category `AttributeSchemaJson` |
| `LISTING_NOT_FOUND` | `404` | Requested listing ID does not exist |
| `LISTING_FORBIDDEN` | `403` | Authenticated user does not own the target listing |
| `LISTING_NOT_EDITABLE` | `409` | Listing status does not allow editing (`Sold`, `Expired`, `Rejected`, `SuspendedByReports`, `Draft`) |
| `LISTING_NOT_MARKABLE_SOLD` | `409` | Seller attempts to mark a non-`Approved` listing as `Sold` |
| `LISTING_UNDER_REVIEW_CANNOT_DELETE` | `409` | Seller attempts to delete a `SuspendedByReports` listing |
| `MODERATION_NOTE_REQUIRED` | `422` | Admin requests revision, rejects, or upholds reports without a note/reason (min 5 chars) |
| `LISTING_NOT_MODERATABLE` | `409` | Admin attempts to moderate a listing not in a moderatable status |
| `CANNOT_REPORT_OWN_LISTING` | `403` | Seller attempts to report their own listing |
| `LISTING_NOT_REPORTABLE` | `409` | Buyer attempts to report a listing that is not `Approved` |
| `REPORT_NOT_FOUND` | `404` | Requested report ID does not exist |
| `NO_OPEN_REPORTS` | `409` | Admin attempts to uphold or dismiss reports when no `Open` reports exist for the listing |

---

## 7. Non-Functional Requirements

- **Security & Auth:** JWT HS256 access tokens + rotating refresh tokens; Web BFF stores tokens in `HttpOnly` cookies; Admin endpoints strictly guarded by `[Authorize(Roles = "Admin")]`; banning a user immediately revokes refresh tokens and invalidates active access checks; rate limiting applied to contact-reveal, OTP requests, and listing reports; R2 uploads validate magic bytes/MIME (`image/jpeg`, `image/png`, `image/webp`) and max 5 MB per photo.
- **Performance:** Target `p95 < 300ms` for proximity listing queries using PostgreSQL bounding-box pre-filter + Haversine sort and composite indexes on `(Status, DistrictId, CategoryId, PriceEgp)`; images served via R2 public CDN URLs.
- **Localization:** Arabic (`ar`, RTL) as default across Web and Mobile with English (`en`, LTR) toggle; Jest `app-wide-i18n-rtl.test.ts` enforces 100% EN/AR key parity.
- **Auditability:** Every Admin moderation decision, manual payment verification, user ban, and forced account reclassification writes an audit record (`AdminId`, `Timestamp`, `Reason/Note`).
- **Operational Agility:** Geo rollout, category price thresholds, auto-hide report count, OTP requirement, and Launch Promo are all configurable at runtime from PostgreSQL without redeploying.

---

## 8. Master Acceptance Criteria (Given / When / Then)

- **AC-01 (Codebase Rename):** **Given** the renamed solution `Jadded.slnx`, **When** `dotnet build API/Jadded.slnx`, `dotnet test API/Jadded.slnx --no-build`, `Web` checks, and `Mobile` checks run, **Then** all builds and test suites pass with 0 errors and 0 warnings.
- **AC-02 (Quota Enforcement):** **Given** a `Starter` user has 1 listing in `PendingReview` or `Approved`, **When** they attempt to create a 2nd listing, **Then** the API returns HTTP `403` with `LISTING_QUOTA_EXCEEDED` and prompts an upgrade.
- **AC-03 (First-Listing Pre-Moderation):** **Given** a newly registered user with 0 prior listings creates a listing priced at `300 EGP` in a category whose `AutoApproveMaxPriceEgp` is `1000`, **When** submitted, **Then** the listing status is set to `PendingReview` (not `Approved`).
- **AC-04 (Per-Category Min Price):** **Given** "Refrigerators" has `MinAllowedPriceEgp = 1500`, **When** a seller submits a refrigerator priced at `100 EGP`, **Then** the API rejects with HTTP `422` `CATEGORY_PRICE_BELOW_MINIMUM`.
- **AC-05 (Auto-Approve vs Admin Review):** **Given** an established user (≥ 1 prior approved listing) creates a listing with `PriceEgp <= AutoApproveMaxPriceEgp` and `ForceAdminReview == false`, **When** submitted, **Then** it transitions immediately to `Approved`.
- **AC-06 (Needs Revision Loop):** **Given** an Admin marks a `PendingReview` listing as `NeedsRevision` with comment "Add clear photo of compressor", **When** the seller updates photos and calls `resubmit`, **Then** the listing returns to `PendingReview` with the same `Id` and no extra quota consumed.
- **AC-07 (Condition Transparency):** **Given** a seller selects `WorkingWithNotes`, **When** they submit without `DefectDescription`, **Then** the API returns HTTP `422` `DEFECT_DESCRIPTION_REQUIRED`.
- **AC-08 (Geo Rollout Gate & Coming Soon Waitlist):** **Given** Cairo has `IsActive = false` (while Alexandria is `IsActive = true`), **When** a buyer selects Cairo in the geo selector, **Then** UI displays a localized "قريباً" Coming Soon card with a "بلّغني لما نفتح" (`POST /api/v1/geo/waitlist`) signup and an option to browse live Alexandria listings; **When** a seller attempts to submit a listing in a Cairo district, **Then** UI warns kindly before submit and API enforces HTTP `422` `GEO_AREA_INACTIVE`.
- **AC-09 (Hyper-Local Proximity & Scoped Pro Boost):** **Given** a buyer searches from Smouha (Alexandria) with `25 km` (or `Full Governorate`) radius, **When** listings are fetched, **Then** results exclude Cairo listings (including `سوبر بيت` Pro listings in Cairo once active) and rank Smouha `سوبر بيت` listings first, followed by Smouha and nearby Alexandria districts sorted by ascending km distance.
- **AC-10 (Individuals-Only Filter):** **Given** a buyer enables `IndividualsOnly = true`, **When** querying listings, **Then** listings from `AccountType == Merchant` (including verified or admin-converted merchants) are excluded.
- **AC-11 (Auth-Gated Contact & Analytics):** **Given** a guest views a listing detail page, **When** they click "Show Phone / WhatsApp", **Then** they are prompted to sign in (`401 CONTACT_AUTH_REQUIRED`); **When** an authenticated user clicks it, **Then** the phone/WhatsApp link is revealed and `WhatsAppClickCount` increments by 1.
- **AC-12 (Abuse Auto-Hide):** **Given** `Moderation.AutoHideReportThreshold = 3`, **When** 3 distinct authenticated users report an `Approved` listing, **Then** the listing automatically transitions to `SuspendedByReports` and disappears from public search.
- **AC-13 (User Ban):** **Given** an Admin bans a user, **When** the ban is committed, **Then** all user listings become hidden, refresh tokens are revoked, and subsequent API calls return HTTP `403 USER_BANNED`.
- **AC-14 (Manual Payment Verification):** **Given** a user uploads an InstaPay screenshot and reference number for `توضيب`, **When** an Admin approves the proof, **Then** the user's `توضيب` subscription activates immediately (`EndsAt = now + 30 days`) and quota increases from 1 to 5.
- **AC-15 (Online Payment Webhook):** **Given** a user completes Paymob/Kashier checkout, **When** the signed webhook arrives, **Then** the subscription activates idempotently without duplicate records.
- **AC-16 (Launch Promo Flag):** **Given** `Subscriptions.LaunchPromoEnabled = true` with `LaunchPromoPlanCode = home_refresh`, **When** a free user creates up to 5 listings, **Then** the quota check honors the promo limit.
- **AC-17 (WhatsApp OTP Feature Flag):** **Given** `Auth.RequireWhatsAppOtpOnFirstListing = true` and `User.IsPhoneVerified = false`, **When** the user submits a listing, **Then** the API returns HTTP `403 PHONE_VERIFICATION_REQUIRED` until Meta WhatsApp OTP (`IWhatsappGateway`) succeeds (no SMS OTP).
- **AC-18 (i18n & RTL Parity):** **Given** Web and Mobile apps are built with Jadded features, **When** `pnpm test` and `npm test` run, **Then** Arabic RTL layout and EN/AR translation key parity pass 100%.
- **AC-19 (`NeedsMaintenance` Price Floor):** **Given** "Refrigerators" has `MinAllowedPriceEgp = 1500`, **When** a seller submits a refrigerator with `Condition = NeedsMaintenance` at `450 EGP` (≥ 30% = `450 EGP` and ≥ `250 EGP` floor), **Then** it passes price validation.
- **AC-20 (7-Day Boost & Scoped Ranking):** **Given** a `عِزال` seller applies 1 Boost to a Smouha (Alexandria) listing, **When** buyers in Smouha query within `25 km` or `Full Governorate`, **Then** the boosted listing has `IsFeatured = true` for 7 days and ranks alongside `سوبر بيت` listings by ascending km distance before non-boosted items.
- **AC-21 (Duplicate Payment Reference):** **Given** an approved or pending manual payment proof with `ReferenceNumber = IP-9988`, **When** another submission uses `IP-9988`, **Then** API returns HTTP `409` `DUPLICATE_PAYMENT_REFERENCE`.
- **AC-22 (Favorites & Share):** **Given** an authenticated buyer favorites a listing, **When** calling `GET /api/v1/favorites`, **Then** the listing appears in their saved list and remains accessible until removed or sold.
- **AC-23 (Self-Service Account Deletion):** **Given** an authenticated user confirms `Delete My Account` (`DELETE /api/v1/auth/me`), **When** processed, **Then** user PII is anonymized, all active listings are hidden, and all tokens are revoked.
- **AC-24 (Admin Access & Bootstrap/Role Governance):** **Given** `BootstrapAdmin__Email` and `BootstrapAdmin__Password` are configured at startup, **When** the API starts, **Then** the Admin account is seeded idempotently with `role = 'Admin'`; **When** a `User` token requests `/admin/*` in `Web/` or `/api/v1/admin/*` on the API, **Then** Web redirects and API returns HTTP `403`; **When** an Admin promotes/demotes another user (not self or last Admin), **Then** the role updates and writes an audit log.
- **AC-25 (Google & Apple Social Sign-In & Account Linking):** **Given** Google (Web/Mobile) and Apple (iOS Mobile) are offered as the primary/default auth options and a user signs in with a valid ID token, **When** `POST /api/v1/auth/oauth/google` or `/apple` verifies the token via JWKS, **Then** the API links/creates a `User` (`role = 'User'`, `IsEmailVerified = true`) in `user_external_logins`, returns JWT + refresh tokens (stored in HttpOnly cookies on Web BFF and `expo-secure-store` on Mobile), sets `requiresProfileCompletion = true` if `PhoneNumber` is missing, and blocks listing creation with HTTP `403 PROFILE_PHONE_REQUIRED` until phone onboarding is completed.
- **AC-26 (Mandatory Email OTP on Email/Password Registration):** **Given** a user registers with Email + Password, **When** submitted, **Then** the API always sends a 6-digit Email OTP via Resend/SMTP (no feature flag) and returns `403 EMAIL_VERIFICATION_REQUIRED` on login until `POST /api/v1/auth/email-otp/verify` succeeds.
