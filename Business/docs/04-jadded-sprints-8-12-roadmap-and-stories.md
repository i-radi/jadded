# Jadded (جَدِّد) — Sprints 8–12 Roadmap, Epics & User Stories

- **Document ID:** `ROADMAP-003`
- **Status:** Draft — awaiting `@i-radi` approval before any implementation
- **Owner:** Product Owner / Stakeholder (`@i-radi`)
- **Date:** 24 December 2026
- **Continues from:** [02-jadded-epics-and-stories.md](./02-jadded-epics-and-stories.md) (Sprints 1–7, `STORY-001`–`034`) and [03-jadded-phase2-ai-roadmap-and-stories.md](./03-jadded-phase2-ai-roadmap-and-stories.md) (`STORY-035`–`045`)
- **New stories in this document:** `STORY-046`–`STORY-070` (`EPIC-11`–`EPIC-14`)
- **Evidence:** post-Sprint-7 code audit of `API/`, `db/`, `Web/`, `Mobile/` (read-only; nothing was built or run)
- **Related:** [integrations master report (EN)](./integrations/integrations-master-report-en.md) · [production go-live checklist (AR)](./integrations/production-go-live-checklist-ar.md) · [store publishing guide (AR)](./integrations/store-publishing-guide-ar.md) · [Borg El Arab marketing plan (AR)](./03-jadded-borg-el-arab-marketing-plan.md)

---

## 1. Business decisions that shape these sprints (`@i-radi`, 24 Dec 2026)

| # | Decision | Consequence |
| :-: | :--- | :--- |
| D1 | **Jadded is resident-to-resident.** Seller and buyer are ordinary people living in homes, with no middleman. | Individuals are the audience; success is measured by individual listings and their contacts. |
| D2 | **Merchants are a temporary seeding tool.** They stay in the app, always carry a visible **"تاجر"** badge, get a lower limit than individuals, and never get ranking priority. | `STORY-055`; merchant-oriented work is deprioritised. |
| D3 | **Launch is fully free, with listing limits.** No paid plans or checkout at launch. | Paid plans stay in code behind a feature flag; pricing and checkout are hidden. |
| D4 | **Proposed limits (to confirm):** 5 active listings per individual, 3 per merchant, 30-day duration with free renewal. | Stored as runtime settings, not code. |
| D5 | **One payment gateway only, when payments open:** Paymob first; Kashier if Paymob cannot be obtained; all other adapters removed. | `STORY-069` (Sprint 12). |
| D6 | **First paid feature will be the single-listing boost for individuals,** not monthly subscriptions. | `STORY-069`. |
| D7 | **Sprints 8 and 9 start first.** Sprints 10–12 are documented here for later. | Sections 4–5 are the next work; 6–8 are backlog. |

Side effect of D3: with purchasing hidden, the App Store rule against selling digital goods outside in-app purchase no longer blocks the iOS launch.

---

## 2. Roadmap

| Sprint | Theme | Stories | Points | Priority |
| :-- | :--- | :--- | :-: | :--- |
| **8** | Launch blockers — no dead ends, free launch mode, measurable campaigns | `STORY-046`–`055` | 45 | **Launch Blocker** |
| **9** | Launch readiness — security, operations, stores, search visibility | `STORY-056`–`062` + `STORY-038` | 50 | **Launch Blocker** (stores and paid scale) |
| **10** | Trust and retention | `STORY-063`–`068` + `STORY-040`, `STORY-041` | 33 | Post-Launch Enhancement |
| **11** | AI listing intelligence (Phase 2, Wave 1) | `STORY-035`–`037`, `039` | 22 | Post-Launch Enhancement |
| **12** | Chat, swap, KYC, first monetization | `STORY-042`–`045` + `STORY-069`, `STORY-070` | 37 | Post-Launch Enhancement |

**Sizing warning.** Sprints 1–7 ran at 18–26 points each. Sprints 8 and 9 are each roughly two sprints of work at that pace. Recommended split, keeping one PR per part:

| Part | Stories | Points | Outcome |
| :-- | :--- | :-: | :--- |
| **8A** | `047`, `048`, `050`, `054`, `055` | 24 | Nobody gets locked out or stuck; app is free and individuals-first; production is correctly configured |
| **8B** | `046`, `049`, `051`, `052`, `053` | 21 | Borg El Arab neighbourhoods, seller notifications, phone-first web, admin controls, campaign tracking |
| **9A** | `056`, `060`, `062` | 18 | Secure, observable, store builds submitted |
| **9B** | `057`, `058`, `059`, `061`, `038` (last) | 32 | Admin numbers, legal pages, SEO, better search, working-proof video |

**Marketing gate:** no paid advertising starts before 8A + 8B are live in production.

---

## 3. Definition of Done (all sprints)

1. Story follows the 6-stage delivery workflow in `AGENTS.md` (business gap gate → contract freeze → parallel implementation → review → QA → one commit per story, one PR per sprint to `Production`, merged manually by `@i-radi`).
2. Quality gates pass: `dotnet build API/Jadded.slnx` (0 warnings) and `dotnet test`; `pnpm typecheck && pnpm lint && pnpm test && pnpm build`; `npm run typecheck && npm test`.
3. Every new user-facing string exists in both `ar` and `en`; i18n parity tests pass.
4. Every schema change is a new numbered file in `db/migrations/` and has been applied once to a real PostgreSQL (Neon branch) before merge.
5. `docs/swagger/jadded-api-v1.json` is regenerated when endpoints change.
6. The sprint's integrations briefing is written and the two master integration reports are updated.
7. No secrets in git.

---

## 4. Sprint 8 — Launch Blockers

**Goal:** a resident can register, post, be told the listing is live, sell, and renew — free, without a dead end — and every campaign visit is measurable.

**Dependencies:** neighbourhood names and coordinates from `@i-radi` (`STORY-046`); confirmation of the limits in D4 (`STORY-055`); P0 accounts created (integrations report, section 4).

**Risks:** migrations `0011` and `0012` have never run on a real PostgreSQL; scope is large (see split above).

**Branch:** `feat/sprint-8-launch-blockers`, cut from `Production` with the avatar feature (`0012_user_avatars.sql`) and the documentation branch merged in, so the sprint ships as one PR.

### 4.0 Business Gap Gate — resolutions approved by `@i-radi` (24 Dec 2026)

These resolutions **override** any conflicting wording in the stories below.

| # | Story | Resolution |
| :-: | :-- | :--- |
| R1 | `055` | While `Subscriptions.PaidPlansEnabled = false`, the listing limit comes **only** from the account type (`Listings.FreeLimitIndividual` = 5, `Listings.FreeLimitMerchant` = 3) and the duration from `Listings.FreeDurationDays` = 30. The launch promo and the `starter` plan are ignored. An admin override (`STORY-052`) wins over all of them. |
| R2 | `055` | When paid plans are switched on later, 5 / 3 remains the free base; plans add on top. (Replaces AC7's "previous behaviour returns" for users without a subscription.) |
| R3 | `055` | Ranking uses four distance bands — same district, up to 10 km, up to 25 km, beyond — and inside each band individuals come before merchants, then newest first. With no district selected every listing is in one band, so all individual listings precede all merchant listings. Plan priority and boosts do not rank while paid plans are disabled, and the "مميز" badge is hidden. |
| R4 | `055` | The whole `/subscription` area (Web and Mobile), `/pricing`, checkout, boost actions and every upgrade link are hidden while paid plans are disabled. Per-listing statistics return with `STORY-068`. Admin pages for plans and payments stay available to Admins. |
| R5 | `055` | A user who is over a newly applicable limit (for example, reclassified to merchant with 5 live listings) keeps existing listings and cannot create new ones until under the limit. |
| R6 | `055` | A public, anonymous `GET /api/config/public` exposes `paidPlansEnabled` and `individualsOnlyDefault`. Clients treat a missing or failed response as "paid plans disabled". The individuals-only choice is remembered on the device; the default applies only when the user has made no explicit choice. |
| R7 | `048` | Renewal is free, unlimited and not re-moderated; it sets `ExpiresAt` to now + the free duration; it is available for an expired listing or one with 7 days or less remaining; it requires a free slot. Expired listings are not editable — renew first, then edit. |
| R8 | `048` | Resubmitting a rejected listing is available **only** when it was rejected in normal moderation. Listings rejected by admin takedown, upheld reports or a ban are final. A new `listings.rejection_source` column (`moderation`, `takedown`, `reports`, `ban`) records the source. Resubmission requires a free slot. |
| R9 | `048` | Reactivating a sold listing is allowed within 7 days, requires a free slot, and grants a fresh duration if the original expiry has passed. |
| R10 | `048` | Scheduled jobs run through a Cloud Scheduler call to an internal endpoint (hourly; the endpoint runs whichever jobs are due). |
| R11 | `049` | Approved, expiring-in-3-days and expired events send **push and email** (web-only users have no push). The BRD notifications matrix is updated accordingly. The in-app inbox stays in `STORY-065`. |
| R12 | `049` | Tapping a listing push opens "My listings". Mobile gains a language switch for signed-in users and remembers the choice. Language is saved through a dedicated `PUT /api/auth/language`. |
| R13 | `047` | The password rule for reset and change equals registration: 8+ characters with an uppercase letter and a digit. |
| R14 | `047` | `forgot` always returns `200`, including when rate-limited (no email is sent). Unverified-email accounts receive the code and a successful reset also verifies the email. Social-only accounts may set a first password this way. Banned accounts receive nothing. `/me` exposes `hasPassword`. |
| R15 | `046` | Neighbourhoods are seeded with approximate coordinates, correctable from the new admin screen. Names: الحي الأول، الحي الثاني، الـ 14 عمارة، الـ 1800، الـ 1200، ابني بيتك، مساكن الجيش، برج العرب القديم، بهيج. The old row stays selectable as "برج العرب الجديدة (عام)", ordered after them. Mobile stops preselecting the first district. Users have no district column, so AC2 applies to listings and waitlist rows only. |
| R16 | `052` | A custom limit overrides every other limit while valid, ranges 1–50 and may be lower than the default. Takedown applies to `Approved` and `SuspendedByReports` listings, closes their open reports as upheld, and is final (R8). Unban restores listings from a stored previous status; for bans made before this sprint, listings with an approval date and an unexpired period return to `Approved`. |
| R17 | `053` | `CompleteRegistration` fires when an account first becomes active (email code verified, or first social sign-in); `SubmitApplication` on listing submission; `Contact` once per listing per browser session. UTM is first-touch, Web only, stored for every sign-up path regardless of the consent choice (first-party data, disclosed in the privacy policy). Pixel, GA4 and Clarity load only after consent, and never on `/admin` or `/account`. |
| R18 | `051` | AC5 (resized thumbnails) moves to `STORY-059`; client-side compression brings uploads under 1 MB. On Web, a photo the browser cannot decode (for example HEIC) shows a clear message asking for a JPG/PNG. Mobile already has the contact bar, so the sticky bar is Web only. |
| R19 | `055` | A listing suspended by reports keeps its listing slot until the reports are resolved (and a ban rejects it with the other live listings). Payment result screens stay reachable when paid plans are switched off; a user already inside the mobile subscription area is not ejected. |
| R20 | `047` | Change password signs out every other device and keeps the caller signed in with a fresh session. A social-only account that calls change gets `409 PASSWORD_NOT_SET` and is sent to the forgot flow. A new password equal to the current one is refused. After any reset or change the user receives a short "your password was changed" email. Reset codes are separate from registration codes and have their own limits. |
| R21 | `054` | Scheduled jobs in production run through an hourly Cloud Scheduler call to `POST /api/internal/jobs/run` with the `X-Jobs-Secret` header (`Jobs__TriggerSecret`, 32+ characters, in Secret Manager); in-process scheduling stays off. The bootstrap admin password is read from Secret Manager. A missing Scheduler permission warns and does not fail the deployment. |
| R22 | `046` | A district never changes governorate. The slug stays editable (duplicates refused); `STORY-059` must redirect old slugs once landing pages exist. Inside Alexandria the nine neighbourhoods come first, then "برج العرب الجديدة (عام)", then the rest. No client preselects a district; the listing form requires an explicit choice. |
| R23 | `049` | Messages caused by someone else or by the system use the recipient's stored language; codes the user requested in the same request use the language of the screen. The language is captured at sign-up. A device with an explicit language choice pushes it to the account at sign-in; a device with no choice adopts the account's language. One message per listing per event (no digest at a limit of 5). Banned, inactive and deleted accounts receive nothing. |
| R24 | `051` | The sticky contact bar is hidden for the owner and for listings that cannot be contacted. Photos keep a 40 MB sanity cap before compression and the server keeps its 5 MB limit as a safety net. Sellers see a source-specific reason: moderation (can resubmit), takedown, reports and ban (final), and a "paused for review" explanation for suspended listings. |
| R25 | `052` | A limit override needs an end date (at most 365 days ahead) and a reason, and is not available for Admin or banned accounts. The moderation queue is ordered by the time a listing entered review. Unban never restores more listings than the user's limit; the rest become `Expired` and can be renewed. Switching to Merchant shows a warning first and stays one-way for the user; an Admin can move a Merchant back to Individual with an audited reason. |
| R26 | `053` | Tracking loads only after "Accept"; "Decline" is equally prominent and remembered for 180 days; a footer link reopens the choice. UTM is first-touch, kept 90 days in the browser, with the referrer host and landing path, and never overwritten. Events carry no personal data. The mobile app has no tracking SDK in this sprint. |

**Technical notes found during the gate:**
- `DatabaseMigrator` uses `public.items` as its "baseline applied" sentinel; `STORY-050` must switch the sentinel in the same change or the boilerplate tables and seed rows are recreated at the next start.
- Listing notifications are currently sent before the transaction commits; `STORY-049` moves them to post-commit.
- `ci.yml` builds PRs to `Production` with demo mode on and `APP_ENV=production`; `STORY-054` changes CI together with the build guard.
- The default Cloud Run region is not changed in code, because changing it creates new services with new URLs; it stays a repository variable.
- The "تاجر" badge for unverified merchants and the "أفراد فقط" filter already exist on both clients.

## `EPIC-11`: Launch Blockers & Free Launch Mode

### `STORY-046`: Borg El Arab Neighbourhood Districts & Admin District Management
- **Sprint:** Sprint 8 (8B) | **Priority:** Highest | **Story Points:** 5 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** resident of Borg El Arab
- **I want to** choose my own neighbourhood when posting and browsing
- **So that** I see what is nearest to me instead of one undivided city
- **Current state:** one district row "برج العرب الجديدة" (`db/migrations/0005_egypt_geo_catalog_and_waitlist.sql`, line 152). Admin can only activate/deactivate districts.
- **Acceptance Criteria:**
  1. **Given** the new migration is applied, **When** the geo catalog is requested, **Then** Alexandria lists the Borg El Arab neighbourhoods confirmed by `@i-radi` (initial list: الحي الأول، الحي الثاني، الـ 14 عمارة، الـ 1800، الـ 1200، ابني بيتك، مساكن الجيش، برج العرب القديم، بهيج), each with its own coordinates, ordered first.
  2. **Given** existing listings and users point at the old single district, **When** the migration runs, **Then** they stay valid: the old row is kept as "برج العرب الجديدة (عام)" and nothing is orphaned.
  3. **Given** an Admin opens `/admin/geo`, **When** they create or edit a district (Arabic name, English name, slug, latitude, longitude, order, active), **Then** it is saved, audited, and appears in the public catalog without a deployment.
  4. **Given** a buyer selects "الـ 1800" with radius "same district", **When** the feed loads, **Then** only listings in that neighbourhood are returned; with 10 km, neighbouring Borg El Arab areas follow in ascending distance.
  5. **Given** a duplicate slug or coordinates outside Egypt, **When** submitted, **Then** the API rejects with `409 DISTRICT_SLUG_DUPLICATE` / `422 DISTRICT_COORDINATES_INVALID`.
- **Tasks:**
  - [ ] DB: migration `0013_borg_el_arab_neighbourhoods.sql`
  - [ ] API: `POST /api/admin/geo/districts`, `PUT /api/admin/geo/districts/{id}` + validators + audit
  - [ ] Web: create/edit dialog in `/admin/geo`; selector shows the new districts
  - [ ] Mobile: selector shows the new districts; no code change expected beyond verification
  - [ ] QA: handler tests + one Postgres-backed test for the migration

### `STORY-047`: Forgot, Reset & Change Password
- **Sprint:** Sprint 8 (8A) | **Priority:** Highest | **Story Points:** 5 | **Labels:** `db`, `api`, `web`, `mobile`
- **As an** email/password user
- **I want to** reset a forgotten password and change my current one
- **So that** I am never locked out of my account
- **Current state:** no endpoint, screen or handler anywhere. An unused `PasswordReset` email template exists. `otp_codes.purpose` CHECK allows only two purposes.
- **Acceptance Criteria:**
  1. **Given** any email address, **When** `POST /api/auth/password/forgot` is called, **Then** the response is always `200` (no account enumeration); if a verified, non-banned, password-capable account exists, a 6-digit code is emailed (10-minute expiry, 5 attempts, 60-second cooldown, 5 per hour).
  2. **Given** a valid code and a new password of 8+ characters, **When** `POST /api/auth/password/reset` is called, **Then** the password is replaced, all refresh tokens are revoked, and the user must sign in again.
  3. **Given** a signed-in user with a password, **When** `POST /api/auth/password/change` is called with the correct current password, **Then** the password changes and other sessions are revoked.
  4. **Given** a social-only account, **When** it requests a reset, **Then** it may set a first password through the same flow.
  5. **Given** a wrong or expired code, **Then** `400 OTP_INVALID_OR_EXPIRED`; rate limit exceeded → `429 OTP_RATE_LIMITED`.
- **Tasks:**
  - [ ] DB: migration extending the `otp_codes.purpose` CHECK with `reset_password`
  - [ ] API: three endpoints on the auth rate-limit policy; AR/EN email
  - [ ] Web: "نسيت كلمة السر؟" link on `/login`, `/forgot-password`, `/reset-password`, change-password in `/account`; BFF actions
  - [ ] Mobile: matching screens and account entry
  - [ ] QA: handler tests incl. enumeration and rate-limit cases

### `STORY-048`: Scheduled Jobs in Production, Listing Renewal & Quota Fix
- **Sprint:** Sprint 8 (8A) | **Priority:** Highest | **Story Points:** 8 | **Labels:** `api`, `web`, `mobile`, `devops`
- **As a** seller on the free limit
- **I want** my expired listing to stop counting against my limit and to be renewable in one tap
- **So that** I am not frozen out of the app after 30 days
- **Current state:** `.github/workflows/production-cd.yml` line 166 hard-codes `Jobs__Enabled=false` with `--min-instances=0`. Expired listings keep status `Approved`, and `ListingStatuses.QuotaConsuming` includes `Approved`. No renew endpoint. `Expired`, `Rejected` and `Sold` are terminal.
- **Acceptance Criteria:**
  1. **Given** Cloud Scheduler calls `POST /api/internal/jobs/run` with a valid OIDC token (or shared secret header), **When** it runs, **Then** due jobs execute once (listing expiry, subscription lifecycle, idempotency and lock clean-up) and the call is idempotent; without valid credentials → `401`.
  2. **Given** a listing whose `ExpiresAt` has passed, **When** the quota is computed, **Then** it is **not** counted, even if the job has not flipped its status yet.
  3. **Given** an `Expired` listing, **When** the owner calls `POST /api/listings/{id}/renew` and has a free slot, **Then** it returns to `Approved` with a new `ExpiresAt`, same id, same photos, no re-moderation unless it was edited.
  4. **Given** an `Approved` listing within 7 days of expiry, **When** the owner renews, **Then** the expiry is extended.
  5. **Given** a `Rejected` listing, **When** the owner edits and resubmits, **Then** it re-enters `PendingReview` (no more dead end).
  6. **Given** a `Sold` listing marked by mistake, **When** the owner calls `POST /api/listings/{id}/reactivate` within 7 days, **Then** it returns to `Approved`.
  7. **Given** the nightly run, **When** a listing expires or is 3 days from expiry, **Then** the seller is notified (`STORY-049`).
- **Tasks:**
  - [ ] API: internal job-trigger endpoint; quota query fix; renew, reactivate, resubmit-from-rejected handlers
  - [ ] DevOps: Cloud Scheduler job (daily 03:00 Africa/Cairo); remove the hard-coded dependency on in-process scheduling; document in integrations briefing
  - [ ] Web & Mobile: "تجديد" action on Expired cards, "تعديل وإعادة إرسال" on Rejected, expiry date on each card
  - [ ] QA: tests for each transition and for quota with past-expiry rows

### `STORY-049`: Listing Notifications & Stored User Language
- **Sprint:** Sprint 8 (8B) | **Priority:** High | **Story Points:** 5 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** seller
- **I want to** be told in my own language when my listing is approved, rejected, about to expire or expired
- **So that** I know it is live and can share it
- **Current state:** approved and expired events only write a log line (`LoggingListingNotificationDispatcher`). Push is sent for subscription events only. Email language is taken from the `Accept-Language` of whoever triggered the event (the Admin, or the payment provider).
- **Acceptance Criteria:**
  1. **Given** a user changes the app language, **When** signed in, **Then** `users.preferred_language` (`ar` default) is saved and used for every later email and push to that user.
  2. **Given** an Admin approves a listing, **When** committed, **Then** the seller receives a push ("إعلانك اتنشر ✅") and an email containing the public link and a share prompt.
  3. **Given** rejection, needs-revision, suspension, 3-days-to-expiry or expiry, **Then** push and email are sent per the BRD notifications matrix, in the seller's language.
  4. **Given** the user taps the push, **Then** the app opens that listing's management screen.
  5. **Given** push delivery fails, **Then** the email is still sent and the failure is logged, never thrown.
- **Tasks:**
  - [ ] DB: `users.preferred_language`
  - [ ] API: real `ListingNotificationDispatcher`; `PUT /api/auth/profile` accepts language
  - [ ] Web: send the chosen language; Mobile: persist language, route listing pushes, localized Android channel with sound
  - [ ] QA: dispatcher tests per event and language

### `STORY-050`: Remove Boilerplate Surfaces
- **Sprint:** Sprint 8 (8A) | **Priority:** High | **Story Points:** 3 | **Labels:** `db`, `api`, `web`, `mobile`
- **As the** platform owner
- **I want** every non-Jadded endpoint, screen and seed row removed
- **So that** production exposes no open write surface and no off-brand content
- **Current state:** `api/products` and `api/items` are writable by any signed-in user; `db/baseline/seed.sql` seeds 14 USD electronics; Mobile shows a "Catalog / الكتالوج" tab and has unguarded `(admin)` screens; `Web/src/features/products` is dead code.
- **Acceptance Criteria:**
  1. **Given** any caller, **When** requesting `/api/products` or `/api/items`, **Then** `404`.
  2. **Given** a fresh database, **When** migrations run, **Then** no sample products or items exist; an existing database has them removed by migration.
  3. **Given** the mobile app, **Then** there is no Catalog tab and no route under `(admin)`.
  4. **Given** the web app, **Then** `features/products`, the `/dashboard` guard entry and create-next-app SVGs are gone.
  5. Architecture tests still pass.
- **Tasks:** remove controllers, features, entities and seed; migration to drop tables; remove Mobile and Web leftovers; update tests.

### `STORY-051`: Phone-First Web, Photo Compression & Visible Moderation Reasons
- **Sprint:** Sprint 8 (8B) | **Priority:** High | **Story Points:** 5 | **Labels:** `web`, `mobile`
- **As a** visitor arriving from Facebook on my phone
- **I want** the site to work properly on a small screen and to accept my camera photos
- **So that** I can browse, contact a seller and post without errors
- **Current state:** `site-header-nav.tsx` is hidden below `lg` with no mobile menu; no sticky contact bar; photos over 5 MB are rejected on both clients; `moderationNote` is shown only for `NeedsRevision`.
- **Acceptance Criteria:**
  1. **Given** a viewport under 1024 px, **Then** a menu button opens navigation (browse, sell, favorites, my listings, account, language) and the header stays on one uncluttered row.
  2. **Given** a listing page on a phone, **Then** a sticky bar shows "اتصال" and "واتساب" at the bottom.
  3. **Given** a photo of any size from the camera or gallery, **When** added, **Then** it is resized client-side to a maximum edge of 1600 px and re-encoded under 1 MB before upload; EXIF location is not uploaded.
  4. **Given** a `Rejected` or `SuspendedByReports` listing, **Then** the seller sees the reason on Web and Mobile.
  5. **Given** the home page on mobile data, **Then** listing images load as resized thumbnails, not originals.
- **Tasks:** Web mobile menu and sticky bar; client compression (Web canvas, `expo-image-manipulator`); reason display; `expo-image` caching on Mobile.

### `STORY-052`: Admin Listing-Limit Override & Direct Takedown
- **Sprint:** Sprint 8 (8B) | **Priority:** Medium | **Story Points:** 3 | **Labels:** `db`, `api`, `web`
- **As a** Platform Admin
- **I want to** give one account a temporary custom listing limit and to remove any live listing
- **So that** I can run the limited "seed merchant" offer and act on bad listings immediately
- **Acceptance Criteria:**
  1. **Given** an Admin sets a custom limit (1–50) with an end date on a user, **Then** the quota uses it until that date and then reverts to the default for the account type; the change is audited.
  2. **Given** an `Approved` listing, **When** an Admin takes it down with a reason (min 5 characters), **Then** it becomes `Rejected`, leaves the feed, and the seller is notified with the reason.
  3. **Given** an Admin unbans a user, **Then** listings rejected only because of the ban are restored to their previous status.
- **Tasks:** `users.listing_limit_override`, `listing_limit_override_until`; admin endpoints; `/admin/users` and `/admin/moderation` actions.

### `STORY-053`: Campaign Tracking (Meta Pixel, GA4, Clarity, UTM)
- **Sprint:** Sprint 8 (8B) | **Priority:** High | **Story Points:** 3 | **Labels:** `db`, `api`, `web`
- **As the** founder running a 5,000 EGP campaign
- **I want** every visit, registration and listing attributed to its source
- **So that** I can stop losing ads and double winning ones
- **Acceptance Criteria:**
  1. **Given** the IDs are configured, **Then** the Pixel, GA4 and Clarity load on every public page; when unset, nothing loads.
  2. **Given** a visitor registers, posts a listing or reveals a contact, **Then** `CompleteRegistration`, `SubmitApplication` and `Contact` (and GA4 equivalents) fire once.
  3. **Given** a visit with UTM parameters, **When** the visitor registers, **Then** `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` are stored on the user and visible in `/admin/users`.
  4. **Given** a first visit, **Then** a consent banner appears and tracking scripts load only after acceptance.
- **Tasks:** `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `NEXT_PUBLIC_CLARITY_PROJECT_ID`; `users.signup_utm_*`; consent banner.

### `STORY-054`: Production Configuration & Deployment Corrections
- **Sprint:** Sprint 8 (8A) | **Priority:** Highest | **Story Points:** 3 | **Labels:** `devops`, `web`, `mobile`
- **As the** owner deploying to production
- **I want** the pipeline and example files to match what the code needs
- **So that** a correct deployment does not depend on manual console edits
- **Acceptance Criteria:**
  1. `production-cd.yml` passes `SITE_URL` to the Web service and reads the bootstrap admin password from Secret Manager.
  2. The Web build fails if `NEXT_PUBLIC_DEMO_MODE=true` while `NEXT_PUBLIC_APP_ENV=production`.
  3. A mobile production build fails when `EXPO_PUBLIC_API_URL` or `EXPO_PUBLIC_WEB_URL` is missing or points at `localhost`.
  4. `Web/.env*.example` and `Mobile/.env.example` list every variable the code reads.
  5. `eas.json` declares the production environment; the default region becomes the one chosen by `@i-radi`.
  6. `ReactQueryDevtools` is not shipped in production bundles.
- **Tasks:** workflow edits; build-time guards; example files; integrations briefing for Sprint 8.

### `STORY-055`: Free Launch Mode, Account-Type Limits, Individuals-First Ranking & Merchant Badge
- **Sprint:** Sprint 8 (8A) | **Priority:** Highest | **Story Points:** 5 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** resident using Jadded
- **I want** the app to be free and to show me my neighbours' listings before any shop's
- **So that** Jadded stays a home-to-home marketplace
- **Current state:** four paid plans with public pricing and checkout; the launch promo grants one plan to everyone regardless of account type; ranking is plan priority → distance → newest; the "تاجر موثّق" badge shows only for verified merchants; unverified merchants are unmarked.
- **Acceptance Criteria:**
  1. **Given** `Subscriptions.PaidPlansEnabled = false` (seeded default), **Then** `/pricing`, checkout, manual-proof submission, boost purchase and every upgrade prompt are hidden on Web and Mobile; `POST /api/subscriptions/checkout` and `/manual-proof` return `403 PAID_PLANS_DISABLED`; existing plan data is untouched.
  2. **Given** the settings `Listings.FreeLimitIndividual` (seed 5) and `Listings.FreeLimitMerchant` (seed 3), **When** a user reaches the limit for their account type, **Then** creation returns `403 LISTING_QUOTA_EXCEEDED` with a message that says the limit, not "upgrade".
  3. **Given** the feed, **When** results are ranked, **Then** within the same distance band individual listings come before merchant listings, then newest first; plan priority is ignored while paid plans are disabled.
  4. **Given** any listing by an account of type `Merchant` (verified or not, including admin-reclassified), **Then** cards and the detail page show a "تاجر" badge; verified merchants show "تاجر موثّق".
  5. **Given** the setting `Discovery.IndividualsOnlyDefault` (seed `false`), **When** set to `true`, **Then** new visitors start with the "أفراد فقط" filter on.
  6. **Given** an Admin, **Then** both limits and both flags are editable in the Admin Portal without a deployment.
  7. **Given** `PaidPlansEnabled` is later set to `true`, **Then** the previous paid behaviour returns without a deployment.
- **Tasks:**
  - [ ] DB: seed the three settings and the flag
  - [ ] API: quota resolver by account type; ranking change in `PublicListingQueries`; guards on payment endpoints
  - [ ] Web & Mobile: hide paid surfaces behind the flag; badge; copy changes
  - [ ] QA: quota, ranking and guard tests

---

## 5. Sprint 9 — Launch Readiness

**Goal:** the product is safe to expose, observable when it breaks, accepted by both stores, and findable on Google.

**Dependencies:** domain decision; Google Play and Apple developer accounts; Sprint 8 in production.

**Risks:** Google Play's 14-day closed test for new personal accounts; App Review timing; a custom domain changes several registered URLs at once.

### 5.0 Sprint 9 resolutions (from the story contracts, 25 Dec 2026)

These resolutions **override** any conflicting wording in the stories below. They were taken from the Decisions sections and addenda of the Sprint 9 contracts; the items listed for confirmation in [the Sprint 9 briefing](./integrations/sprint-9-integrations.md) section 11 are open for `@i-radi` to overrule.

| # | Story | Resolution |
| :-: | :-- | :--- |
| R27 | `056` | In Production the API refuses to start with empty CORS origins, `*`, or anything but absolute `https` origins without path or trailing slash. The deploy workflow passes the Web origin (`SITE_URL`, plus `CORS_EXTRA_ORIGINS`). |
| R28 | `056` | Security headers on API and Web; the Web Content-Security-Policy is enforced with an allow-list and no nonce (pages stay cacheable); framing is denied. |
| R29 | `056` | Payment-proof files live in a private bucket, have no public URL and are served only to their owner or an Admin; existing objects are moved. Until the private bucket is configured, upload is refused with a clear error. |
| R30 | `056` | One normalised phone per non-deleted user. The migration keeps a duplicated number on a banned account first, otherwise on the oldest verified one, clears the others and audits it; `409 PHONE_ALREADY_IN_USE`. |
| R31 | `056` | Reuse of a rotated refresh token revokes every session of the user, with a 30-second grace for honest races. |
| R32 | `056` | Failed logins are counted per email + client IP (delay from the 5th in 15 minutes) and per email alone (from the 20th); `429` + `Retry-After`, progressive, at most 15 minutes, identical for unknown emails. Wrong current password and reset-code requests are throttled too (for reset requests this overrides R14's "always 200"). |
| R33 | `056` | Account deletion needs the password or a fresh provider token; files are purged by the scheduled job (after 30 days if a listing has an open report); campaign data is cleared. |
| R34 | `056` | The Web server forwards the real client IP; the API trusts it only with a shared secret. |
| R35 | `056` | `password/forgot` answers after a fixed floor so timing reveals nothing. |
| R36 | `056` | A password change removes the push tokens of all devices. Admin accounts may reset by email and receive the changed-password notice. |
| R37 | `060` | On Mobile, Arabic is always right-to-left and English left-to-right whatever the phone language; applied with an app reload, persisted, switchable from Account. |
| R38 | `060` | Bilingual iOS permission strings; `/listings/{id}` universal and app links; `.well-known` files served from environment variables, `404` when unset. |
| R39 | `060` | `eas submit` profiles; a minimum app version per platform as a runtime setting; older apps get a forced-update screen that fails open. |
| R40 | `060` | iOS declares no non-exempt encryption. Tablets are disabled (iPads may run the app in compatibility mode). |
| R41 | `060` | Reviewer accounts are ordinary accounts with no backdoor; audited Admin "verify phone" and "clear phone" actions. |
| R42 | `060` | Edit profile on Web and Mobile never downgrades a Merchant; network errors are localised. |
| R43 | `060` | Block a user moved in from `STORY-066`: their listings leave the blocker's feed, search and favourites and they cannot reveal the blocker's contact. Reporting a user stays in Sprint 10. |
| R44 | `062` | One error-tracking service, Sentry, optional by environment on all three apps, with release and environment tags, personal data scrubbed, errors only. |
| R45 | `062` | Google Cloud Monitoring uptime checks and email alerts from a warn-only workflow step. The home page and API liveness are checked every minute; the database checks every 5 minutes, so a database-only outage may take about 7 minutes to alert. |
| R46 | `062` | Real-PostgreSQL tests run only when `JADDED_TEST_DB` is set; CI provides `postgres:17`. |
| R47 | `062` | The smoke test is an on-demand workflow with secrets that cleans up after itself; it refuses production hosts unless `allow_production` is set, and full (database) mode never runs against production. Run it after the first deploy. |
| R48 | `062` | Neon backup and restore is a documented procedure; the rehearsal is the owner's step and AC5 stays open until it is recorded. |
| R49 | `057` | KPIs are computed from the database with `Africa/Cairo` calendar days; contact reveals are recorded one row each from this release. |
| R50 | `057` | Every admin table exports the current filter to CSV (UTF-8 BOM, formula-safe, at most 10,000 rows, refused above that, audited). |
| R51 | `057` | One pending-work email digest to admins from the hourly job, with runtime thresholds and interval. WhatsApp and Telegram are deferred. |
| R52 | `057` | `/admin/listings` covers every status and deleted listings with a read-only detail view; `/admin/audit` is searchable by actor, action, entity and date. |
| R53 | `058` | Language is a cookie; the server renders `lang` and `dir` through an internal `[lang]` segment, so URLs do not change. |
| R54 | `058` | The eight policy pages are written in Arabic and English and published as drafts pending owner and lawyer review, with a "last updated" date and one version constant. |
| R55 | `058` | Terms and privacy acceptance (version, time) is recorded at sign-up; anyone whose stored version differs is asked once. Registration without it is refused, so API, Web and Mobile ship together. |
| R56 | `058` | Western digits in both languages; dates shown in `Africa/Cairo`. |
| R57 | `058` | An audited Admin "delete account on request" action honours emailed deletion requests. |
| R58 | `059` | Landing pages `/c/{category}`, `/a/{district}` and their combination; indexable only when active with visible listings; renamed slugs redirect. |
| R59 | `059` | Sold or expired listings (up to 90 days) show a helpful `noindex` page with similar listings; older, rejected, deleted or banned ones are not-found. |
| R60 | `059` | Thumbnails are made once by the API at upload and served from R2. Metadata (including GPS) is removed from newly uploaded photos and avatars; existing files are a follow-up. |
| R61 | `059` | Cached pages and data are anonymous only; anything for a signed-in visitor is fetched per request. |
| R62 | `059` | Only the Arabic version is indexed at launch. |
| R63 | `061` | Search uses one Arabic normalisation plus a short explicit list of colloquial spellings; no blanket ث to ت folding. |
| R64 | `061` | A database-maintained search column with a `pg_trgm` index; every query word must match title, description, brand or category names. |
| R65 | `061` | `nearest` (default) keeps R3; newest and price sorts are true sorts, with "individual first" only as a tie-break. |
| R66 | `061` | A view counts once per visitor per listing per 24 hours; only salted hashes are stored. |
| R67 | `038` | Videos live in the private bucket and play through a short-lived signed URL issued after an access check. |
| R68 | `038` | The API reads the duration from the MP4, MOV or WebM container, refuses what it cannot read, and removes location and metadata before storing. |
| R69 | `038` | Video has its own storage headroom (photos always keep a reserve) and per-user upload limits. |
| R70 | `038` | The hourly job deletes video files: sold or expired after 7 days; takedown or reports after 30 days as evidence. Deviates from AC7 for sold listings. |
| R71 | `038` | Mobile adds `react-native-compressor` and `expo-video`; recording includes sound, so the microphone permission is requested again. |
| R72 | `038` | A listing with a new video is always reviewed; an Admin can remove only the video, audited, and the seller sees the reason. |

## `EPIC-12`: Launch Readiness

### `STORY-056`: Security Hardening
- **Sprint:** Sprint 9 (9A) | **Priority:** Highest | **Story Points:** 5 | **Labels:** `db`, `api`, `web`
- **As the** platform owner
- **I want** the known security gaps closed
- **So that** user data and accounts are protected from day one
- **Acceptance Criteria:**
  1. **Given** Production with an empty `Cors:AllowedOrigins`, **Then** the API refuses to start.
  2. **Given** any API or Web response, **Then** it carries HSTS, `X-Content-Type-Options: nosniff`, frame protection, a referrer policy, and (Web) a Content-Security-Policy that allows only the required origins.
  3. **Given** a payment-proof screenshot or KYC-class file, **When** requested without an Admin or owner session, **Then** `403`; such files are never served from a public bucket URL.
  4. **Given** a phone number already used by another active account, **When** saved, **Then** `409 PHONE_ALREADY_IN_USE`.
  5. **Given** a revoked refresh token is presented again, **Then** every session of that user is revoked.
  6. **Given** five failed logins for one account in 15 minutes, **Then** further attempts are delayed.
  7. **Given** account deletion, **Then** it requires the password or a fresh social sign-in, and the user's listing photos are deleted from storage.
- **Tasks:** startup validation; headers middleware and Next `headers()`; authenticated file routes; unique partial index on phone; token-reuse detection; storage clean-up job.

### `STORY-057`: Admin KPI Dashboard, Audit Log, Exports & Pending-Work Alerts
- **Sprint:** Sprint 9 (9B) | **Priority:** High | **Story Points:** 8 | **Labels:** `api`, `web`
- **As a** solo Admin
- **I want** the numbers, the history and a nudge when work is waiting
- **So that** I can run the marketplace in 30–60 minutes a day
- **Acceptance Criteria:**
  1. **Given** `/admin`, **Then** it shows for today / 7 days / 30 days: new users, active listings split by individual and merchant, **merchant share of active listings**, listings awaiting review, contact reveals, share of listings contacted within 7 days of posting, waitlist sign-ups, and sign-ups by UTM source.
  2. **Given** `/admin/audit`, **Then** the audit log is searchable by actor, action, entity and date.
  3. **Given** any admin table, **Then** it exports the current filter to CSV.
  4. **Given** a listing, report or proof has waited longer than a configurable time, **Then** the Admin receives one email digest (and optionally a WhatsApp or Telegram message) rather than one message per item.
  5. **Given** `/admin/listings`, **Then** an Admin can search and open any listing in any status.
- **Tasks:** KPI query endpoints; audit and export endpoints; dashboard page; digest job.

### `STORY-058`: Legal & Policy Pages and Server-Side Locale
- **Sprint:** Sprint 9 (9B) | **Priority:** High | **Story Points:** 5 | **Labels:** `web`, `mobile`, `business`
- **As a** user, a store reviewer or an ad platform
- **I want** complete terms and policies in Arabic and English
- **So that** the product is trustworthy and accepted for listing and advertising
- **Acceptance Criteria:**
  1. `/terms`, `/privacy`, `/safety`, `/prohibited-items`, `/contact`, `/about`, `/faq` and `/delete-account` exist in Arabic and English, with content approved by `@i-radi`.
  2. The privacy policy names every data category collected, every processor used, retention periods and the deletion procedure.
  3. Registration shows and records acceptance of terms and privacy (timestamp and version).
  4. The chosen language is stored in a cookie; the server renders the right `lang` and `dir` with no flash; the proxy forwards the chosen language to the API.
  5. Error, not-found and admin pages use the dictionaries; all numbers use one digit convention.
- **Tasks:** content drafting (Business); pages; consent fields on `users`; locale cookie; Mobile `legal` screen links.

### `STORY-059`: Search-Engine Visibility
- **Sprint:** Sprint 9 (9B) | **Priority:** Medium | **Story Points:** 8 | **Labels:** `web`
- **As a** person searching Google for "غسالة مستعملة برج العرب"
- **I want** Jadded listings to appear
- **So that** I find the marketplace without an ad
- **Acceptance Criteria:**
  1. `sitemap.xml` lists the home page, category pages, area pages and every approved listing; `robots.txt` blocks `/admin`, `/api` and account pages.
  2. Category and area landing pages exist (for example `/c/refrigerators`, `/a/new-borg-el-arab`, and the combination), server-rendered with listing links.
  3. The home feed's first page is server-rendered.
  4. Listing pages carry Product/Offer JSON-LD; every page has a title, description, canonical URL and Open Graph image.
  5. Images are served resized and cached, not streamed at full size through the Node server.
  6. Sold and expired listing pages return a helpful page with similar listings, not a bare 404.
- **Tasks:** `sitemap.ts`, `robots.ts`, landing routes, structured data, image pipeline, `metadataBase`.

### `STORY-060`: Mobile Store Readiness
- **Sprint:** Sprint 9 (9A) | **Priority:** Highest | **Story Points:** 8 | **Labels:** `mobile`, `web`, `devops`
- **As the** owner submitting to Google Play and the App Store
- **I want** the app to meet store requirements and behave correctly in Arabic
- **So that** it is approved on the first review
- **Acceptance Criteria:**
  1. Arabic always renders right-to-left regardless of the phone's language; the chosen language survives restart and is switchable from the account screen.
  2. Permission prompts (camera, photos, notifications) are in Arabic and English and explain the purpose.
  3. Shared `https://<web-host>/listings/{id}` links open the app when installed (universal links and app links), otherwise the website.
  4. `eas submit` is configured for both stores; an app version below the server's minimum shows a forced-update screen.
  5. iOS declares encryption exemption; tablets are either supported with layouts or disabled.
  6. A reviewer demo account exists and is documented.
  7. Edit profile is available and never downgrades a merchant to individual; a network error shows a localized message.
- **Tasks:** `I18nManager` handling and persistence; `app.config.js` (`locales`, `infoPlist`, `associatedDomains`, `intentFilters`); `.well-known` files on Web; `eas.json` submit; minimum-version endpoint; profile screen.

### `STORY-061`: Search Quality & Sorting
- **Sprint:** Sprint 9 (9B) | **Priority:** Medium | **Story Points:** 5 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** buyer
- **I want** search to understand Arabic spelling variants and to sort results
- **So that** I find the item whatever way I type it
- **Acceptance Criteria:**
  1. Searching "غساله" finds "غسالة"; "ثلاجه" finds "ثلاجة"; "تلاجة" finds "ثلاجة"; أ/إ/آ/ا and ى/ي are equivalent; diacritics are ignored.
  2. Search matches title, description, brand and category name, using an index (no sequential scan at 10,000 listings).
  3. The user can sort by nearest (default), newest, price ascending and price descending.
  4. View counts ignore repeat views from the same visitor within 24 hours.
- **Tasks:** normalised search column with trigram index; sort parameter; clients; view de-duplication.

### `STORY-062`: Observability & Real-Database Tests
- **Sprint:** Sprint 9 (9A) | **Priority:** High | **Story Points:** 5 | **Labels:** `api`, `web`, `mobile`, `qa`, `devops`
- **As the** owner
- **I want to** know when production breaks before a user tells me
- **So that** I can fix it fast
- **Acceptance Criteria:**
  1. Unhandled errors from API, Web and Mobile reach one error-tracking service with release and environment tags, with personal data scrubbed.
  2. Uptime checks on `/health/ready` and the web home page alert by email within 5 minutes.
  3. CI runs an integration suite against a real PostgreSQL covering migrations from empty, the proximity query, unique indexes and the payment-reference rule.
  4. One end-to-end smoke test (register → post → approve → contact reveal) runs on demand against a deployed environment.
  5. Neon backup retention is documented and one restore has been rehearsed.
- **Tasks:** SDK wiring; uptime checks; Postgres service in `ci.yml`; smoke script; restore rehearsal note.

### `STORY-038`: Working-Proof Video on a Listing (moved from Sprint 11 and simplified)
- **Sprint:** Sprint 9 (9B, delivered last) | **Priority:** Medium | **Story Points:** 6 | **Labels:** `db`, `api`, `web`, `mobile`
- **Decision:** `@i-radi`, 24 Dec 2026 — brought forward from Sprint 11. This text replaces the Phase 2 version of `STORY-038` (20 seconds, 8 points).
- **As a** buyer considering a used appliance from a neighbour
- **I want to** watch one short video showing the appliance switched on and working
- **So that** I do not make a wasted trip
- **Acceptance Criteria:**
  1. **Given** a category flagged `allows_video` (powered appliances: refrigerators, washing machines, microwaves, air conditioners, screens and similar), **When** a seller creates or edits a listing, **Then** they may attach **one optional** video; other categories show no video field.
  2. **Given** a video longer than **30 seconds** or larger than **25 MB**, **When** it is selected, **Then** it is rejected before upload with a clear message (`422 VIDEO_TOO_LONG` / `413 VIDEO_TOO_LARGE` if it reaches the API).
  3. **Given** the mobile app, **When** a video is chosen or recorded, **Then** it is compressed on the device to 720p H.264 MP4 before upload.
  4. **Given** the website, **When** a video is chosen, **Then** MP4, MOV and WebM are accepted within the same limits, with no browser-side transcoding; a format the API cannot accept returns `415 VIDEO_TYPE_NOT_ALLOWED`.
  5. **Given** a listing with a video, **Then** it always goes to manual review (never auto-approved), and the Admin can play the video in the moderation drawer and remove it without rejecting the listing.
  6. **Given** an approved listing with a video, **Then** cards and the detail page show a **"فيديو تشغيل"** badge (never "مضمون"), the detail page plays it on tap (not auto-play, muted by default), and the feed offers a "بفيديو تشغيل" filter.
  7. **Given** a listing is sold, expired for more than 7 days, rejected or deleted, **When** the scheduled job runs, **Then** its video file is deleted from storage.
  8. **Given** the media storage cap is reached, **Then** video upload is refused with a clear message while photo upload keeps its existing behaviour.
  9. **Given** an Admin, **Then** `allows_video` is editable per category in `/admin/categories`, and the two limits are runtime settings (`Listings.VideoMaxSeconds` = 30, `Listings.VideoMaxMb` = 25).
- **Tasks:**
  - [ ] DB: `categories.allows_video`; `listings.video_storage_key`, `video_url`, `video_duration_seconds`; seed the flag for powered-appliance categories
  - [ ] API: upload and delete endpoints with size, type and duration validation; moderation routing; purge step in the scheduled job; feed filter
  - [ ] Web: field in the listing form, player, badge, filter, admin playback and removal
  - [ ] Mobile: pick or record, on-device compression, player, badge, filter
- **Dependencies:** scheduled jobs (`STORY-048`); R2 storage configured.
- **Risks:** extra manual review time per listing; videos may show faces or home interiors; iPhone HEVC files uploaded from the website may not play on some Android browsers; a video proves the appliance switches on, not that it is fault-free.

---

## 6. Sprint 10 — Trust & Retention (backlog, ready to start after launch)

**Goal:** residents trust each other enough to transact repeatedly and have reasons to return.

**Dependencies:** real usage data from launch; Sprint 8 notifications (`STORY-049`).

**Risks:** ratings can be gamed with few users; anti-spam rules can block honest sellers if tuned without data.

**Carried from the Phase 2 document with unchanged acceptance criteria:** `STORY-040` Saved Search Alerts (4 pts), `STORY-041` Post-Contact Seller Trust Score & Quick Ratings (5 pts).

## `EPIC-13`: Community Trust & Retention

### `STORY-063`: Public Seller Profile
- **Sprint:** Sprint 10 | **Priority:** High | **Story Points:** 5 | **Labels:** `api`, `web`, `mobile`
- **As a** buyer deciding whether to visit a seller
- **I want to** see who they are and what else they are selling
- **So that** I can judge whether this is a real neighbour
- **Acceptance Criteria:**
  1. **Given** a listing, **When** I tap the seller card, **Then** a profile opens with first name and initial, avatar, account type badge ("فرد" / "تاجر" / "تاجر موثّق"), neighbourhood, member-since month, verified-phone mark, counts of active and sold listings, and trust score when `STORY-041` is live.
  2. **Given** the profile, **Then** the seller's other active listings are shown, paged.
  3. **Given** the profile, **Then** phone, email and full surname are never shown; contact is revealed only through a listing.
  4. **Given** a banned or deleted seller, **Then** the profile returns not-found.
  5. **Given** a merchant profile, **Then** the showroom name is shown and the "تاجر" badge is prominent.
- **Tasks:** `GET /api/sellers/{id}` and `/listings`; `/sellers/[id]` page with metadata; mobile screen; link from seller cards.

### `STORY-064`: Merchant Disclosure & Verification Request
- **Sprint:** Sprint 10 | **Priority:** Medium | **Story Points:** 3 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** resident
- **I want** shops to be clearly identified and unable to pose as individuals
- **So that** "أفراد فقط" really means homes
- **Acceptance Criteria:**
  1. **Given** an individual account with more than a configurable number of listings created in 30 days (seed 8) or with repeated listings in one subcategory, **Then** it is flagged in `/admin/users` as a possible disguised merchant.
  2. **Given** an Admin reclassifies an account to merchant, **Then** the user is notified with the reason, the merchant limit applies, and the badge appears on all their listings at once.
  3. **Given** a merchant, **When** they request verification with a shop-front photo and shop name, **Then** the request enters an Admin queue; approval or rejection (with reason) notifies them.
  4. **Given** a reclassified user disagrees, **Then** they can submit one appeal message, visible to the Admin.
- **Tasks:** detection query; `merchant_verification_requests` table; request, approve and reject endpoints; admin queue; client request form.

### `STORY-065`: In-App Notification Inbox & Preferences
- **Sprint:** Sprint 10 | **Priority:** High | **Story Points:** 5 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** user
- **I want** one place that lists everything Jadded told me, and control over what I receive
- **So that** I never miss a message about my listing and am not spammed
- **Acceptance Criteria:**
  1. **Given** any notification event, **Then** a row is stored in `notifications` (type, title and body in the user's language, link target, read flag).
  2. **Given** the bell icon, **Then** it shows the unread count; opening the inbox lists notifications newest first, paged; tapping one marks it read and opens its target.
  3. **Given** "mark all as read", **Then** the count becomes zero.
  4. **Given** preferences, **Then** the user can switch push and email on or off per group (my listings, saved searches, tips); account-security messages cannot be disabled.
  5. **Given** the mobile app icon, **Then** the badge equals the unread count.
  6. Notifications older than 90 days are purged.
- **Tasks:** tables `notifications`, `notification_preferences`; endpoints; bell and inbox on Web and Mobile; dispatcher writes to the inbox.

### `STORY-066`: Report & Block a User
- **Note (Sprint 9):** "block a user" (AC2 and the `user_blocks` table) was delivered in Sprint 9 under `STORY-060` (R43). "Report a user" (AC1, AC3, AC4) remains in this story.
- **Sprint:** Sprint 10 | **Priority:** Medium | **Story Points:** 3 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** user who met a dishonest or abusive person
- **I want to** report them and stop seeing them
- **So that** I feel safe and the Admin can act
- **Acceptance Criteria:**
  1. **Given** a seller profile or a revealed contact, **When** I report the user with a reason (fraud, harassment, disguised merchant, no-show, other) and optional details, **Then** it enters the Admin reports queue; one open report per reporter per user.
  2. **Given** I block a user, **Then** their listings disappear from my feed and they cannot reveal my contact.
  3. **Given** an Admin upholds a user report, **Then** they can warn (recorded strike), reclassify or ban; three strikes flag the account.
  4. **Given** my report is resolved, **Then** I receive a notification that it was reviewed.
- **Tasks:** `user_reports`, `user_blocks`, `users.strike_count`; endpoints; admin queue tab; client actions.

### `STORY-067`: Anti-Spam & Duplicate Controls
- **Sprint:** Sprint 10 | **Priority:** Medium | **Story Points:** 5 | **Labels:** `db`, `api`, `web`
- **As a** buyer
- **I want** a feed without duplicates, bait and off-platform advertising
- **So that** every listing is a real item
- **Acceptance Criteria:**
  1. **Given** a seller submits a listing whose title, category and price match one of their active listings, or whose photo hash matches an active listing, **Then** it is routed to review with a "possible duplicate" flag.
  2. **Given** a title or description containing a blocked term, a phone number or a link, **Then** submission is rejected with a clear message, or routed to review according to the term's severity.
  3. **Given** an Admin, **Then** the blocked-terms list is editable in the Admin Portal.
  4. **Given** a user creates more than a configurable number of listings in 24 hours (seed 5), **Then** further creations return `429 LISTING_DAILY_LIMIT`.
  5. **Given** a phone number belonging to a banned account, **Then** it cannot be used to register again.
- **Tasks:** perceptual hash on upload; `blocked_terms`, `banned_phones`; evaluator additions; admin page.

### `STORY-068`: Seller Weekly Digest & Re-Engagement
- **Sprint:** Sprint 10 | **Priority:** Medium | **Story Points:** 3 | **Labels:** `api`, `web`, `mobile`
- **As a** seller
- **I want** a short weekly summary and useful nudges
- **So that** I know my listing is working and what to do if it is not
- **Acceptance Criteria:**
  1. **Given** a seller with at least one active listing, **Then** once a week they receive views and contacts per listing, in their language, with one suggestion (lower the price, add a photo, renew).
  2. **Given** a listing with no contact after 10 days, **Then** the seller receives one tip notification.
  3. **Given** a user who registered but posted nothing after 24 hours, **Then** they receive one "post your first item" nudge.
  4. **Given** a listing marked sold, **Then** the seller is asked "sold through Jadded?" and the answer is stored for KPIs.
  5. Every digest and nudge respects the preferences of `STORY-065`.
- **Tasks:** scheduled job; templates; `listings.sold_via_jadded`; KPI addition.

---

## 7. Sprint 11 — AI Listing Intelligence (backlog)

**Goal:** posting takes under 30 seconds and risky listings are flagged automatically, within a 10–25 USD monthly budget.

**Stories (full text and acceptance criteria in the Phase 2 document):**

| Story | Title | Points |
| :-- | :--- | :-: |
| `STORY-035` | Bundled AI Listing Assistant (auto-fill, fair price, dealer risk, image fraud in one call) | 8 |
| `STORY-036` | Conservative AI Moderation Routing & Admin AI Risk Badges | 5 |
| `STORY-037` | Egyptian Arabic Natural-Language Smart Search | 5 |
| `STORY-039` | Apartment Liquidation / Move-Out Bundles & Viral Share Card | 4 |

**Adjustments required by decisions D1–D3 before this sprint starts:**
- `STORY-038` (working-proof video) was moved to Sprint 9; see section 5.
- `STORY-035`/`036`: the dealer-risk score feeds the disguised-merchant flag of `STORY-064` instead of a separate mechanism.
- `STORY-039`: bundles suit the relocating household — the strongest source of individual supply; a bundle counts as one listing against the limit.
- `STORY-037` builds on the normalised search of `STORY-061`.

**Dependencies:** OpenRouter account and key (`Ai__OpenRouterApiKey`); R2 capacity for video; scheduled jobs (`STORY-048`).

**Risks:** model cost drift; wrong AI auto-fill presented as fact; video storage growth.

---

## 8. Sprint 12 — Chat, Swap, KYC & First Monetization (backlog)

**Goal:** residents can negotiate privately inside Jadded, and the first optional paid feature opens through a single gateway.

**Stories carried from the Phase 2 document:**

| Story | Title | Points |
| :-- | :--- | :-: |
| `STORY-042` | Privacy-First In-App Chat & "Chat Only" Phone Option | 10 |
| `STORY-043` | Swap / Trade-In Mode (يقبل البدل) | 6 |
| `STORY-044` | Optional Individual KYC Verification | 6 |
| `STORY-045` | Admin KYC Verification Queue | 4 |

**Gate for the two monetization stories below (all must hold):** at least 300 active individual listings; at least 40% of listings contacted within 7 days of posting; the chosen gateway approved and tested in its sandbox.

## `EPIC-14`: First Monetization (Single Gateway)

### `STORY-069`: Single Payment Gateway & Single-Listing Boost for Individuals
- **Sprint:** Sprint 12 | **Priority:** Medium | **Story Points:** 8 | **Labels:** `db`, `api`, `web`, `mobile`, `devops`
- **As a** resident who wants to sell quickly
- **I want to** pay once to feature one listing for 7 days
- **So that** it is seen first in my area, without subscribing to anything
- **Current state:** Paymob EG and Kashier EG adapters exist with signed webhooks, never exercised against a sandbox; Moyasar, Paymob KSA, stub and payout adapters also exist; `Subscriptions.SingleBoostPriceEgp` (50) is stored with no purchase flow; boosts exist only as a plan allowance.
- **Acceptance Criteria:**
  1. **Given** the gateway chosen by `@i-radi` (Paymob; Kashier only if Paymob is unobtainable), **Then** it is the only adapter registered; the other gateway, Moyasar, Paymob KSA and payout adapters and their settings are removed from code, configuration and documentation. The stub remains for development only.
  2. **Given** `Boosts.SinglePurchaseEnabled = true`, **When** the owner of an `Approved` listing chooses "ميّز إعلانك", **Then** a checkout for the configured price opens; on the signed, amount-checked webhook the listing is featured for 7 days within the buyer's geo scope.
  3. **Given** the same webhook arrives twice, **Then** only one boost is created.
  4. **Given** an invalid signature, **Then** `401` and nothing is activated.
  5. **Given** a boosted **merchant** listing, **Then** boosting is unavailable unless `Boosts.MerchantsAllowed = true` (seed `false`).
  6. **Given** a featured listing, **Then** it shows a "مميز" badge and ranks ahead of non-featured listings in the same distance band.
  7. **Given** iOS, **Then** the purchase entry is hidden unless in-app purchase has been implemented (separate decision).
  8. **Given** one sandbox payment end to end, **Then** the result is recorded in the sprint's integrations briefing before the flag is switched on in production.
  9. **Given** paid plans are enabled, **Then** a plan's listing slots are **added on top of** the free base (5 for individuals, 3 for merchants, R2); a plan never lowers the free base.
  10. **Given** any ranking, **Then** within the same distance band an individual's listing always ranks above a merchant's listing, including a boosted or higher-plan merchant listing (R3 holds permanently, not only during the free launch).
  11. **Given** an Admin switches `Subscriptions.PaidPlansEnabled` off again, **Then** the switch is refused (or requires an explicit confirmation step) until active subscriptions, running boosts and pending manual proofs have been handled: subscriptions keep their slots until their paid period ends, running boosts finish their period, and pending proofs are approved or rejected with a refund note — nobody who paid silently loses what they bought.
- **Tasks:** adapter removal; `listing_boost_purchases`; checkout and webhook handling for the boost product; client flow; return page; briefing.

### `STORY-070`: Receipts & Payment History
- **Sprint:** Sprint 12 | **Priority:** Low | **Story Points:** 3 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** user who paid
- **I want** a receipt and a list of my payments
- **So that** I have proof and can raise a problem
- **Acceptance Criteria:**
  1. **Given** a successful payment, **Then** a receipt (number, date, item, amount in EGP, gateway reference) is emailed in the user's language and available as a PDF.
  2. **Given** the account screen, **Then** "مدفوعاتي" lists all payments with status.
  3. **Given** `/admin/payments`, **Then** an Admin sees all online payments, can search by reference, and can mark a refund with a reason (the refund itself is issued in the gateway dashboard).
  4. **Given** a failed or abandoned payment, **Then** it is listed as such and nothing is activated.
- **Tasks:** `payments` ledger table; PDF rendering through the existing renderer; endpoints; client screens; admin tab.

---

## 9. Standardized error codes introduced by `STORY-046`–`070`

| Error Code | HTTP | Trigger |
| --- | --- | --- |
| `DISTRICT_SLUG_DUPLICATE` | `409` | Admin creates a district with an existing slug |
| `DISTRICT_COORDINATES_INVALID` | `422` | District coordinates outside Egypt's bounding box |
| `PAID_PLANS_DISABLED` | `403` | Checkout, manual proof or boost purchase while `Subscriptions.PaidPlansEnabled = false` |
| `LISTING_NOT_RENEWABLE` | `409` | Renew called on a listing that is not expired or near expiry |
| `LISTING_DAILY_LIMIT` | `429` | Daily listing-creation cap reached |
| `PHONE_ALREADY_IN_USE` | `409` | Phone number belongs to another active account |
| `PASSWORD_CURRENT_INVALID` | `400` | Change password with a wrong current password |
| `USER_BLOCKED` | `403` | Contact reveal against a user who blocked the caller |
| `DUPLICATE_USER_REPORT` | `409` | Second open report by the same reporter on the same user |
| `BOOST_NOT_AVAILABLE` | `403` | Boost purchase disabled, or not allowed for the account type |
| `VIDEO_TOO_LONG` | `422` | Listing video longer than `Listings.VideoMaxSeconds` |
| `VIDEO_TOO_LARGE` | `413` | Listing video larger than `Listings.VideoMaxMb` |
| `VIDEO_TYPE_NOT_ALLOWED` | `415` | Listing video is not MP4, MOV or WebM |
| `VIDEO_NOT_ALLOWED_FOR_CATEGORY` | `409` | Video attached to a listing whose category does not allow video |

---

## 10. Open items for `@i-radi`

1. Confirm the limits in D4 (5 individual, 3 merchant, 30 days).
2. Confirm the Borg El Arab neighbourhood list and supply coordinates (`STORY-046`).
3. Choose the scheduled-jobs approach: Cloud Scheduler trigger (recommended) or an always-on instance.
4. Decide on a custom domain before Sprint 9 (`STORY-059`, `STORY-060`).
5. Should "أفراد فقط" be on by default (`Discovery.IndividualsOnlyDefault`)?
6. Approve splitting Sprints 8 and 9 into the A/B parts in section 2.
7. Jira CSV for `STORY-046`–`070` has not been generated yet.
