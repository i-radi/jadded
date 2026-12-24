# Jadded (جَدِّد) — Phase 2 AI Roadmap, Epics & User Stories

- **Document ID:** `ROADMAP-002` (Phase 2)
- **Status:** Approved for Planning
- **Owner:** Product Owner / Stakeholder (`@i-radi`)
- **Continues From:** [02-jadded-marketplace-brd.md](./02-jadded-marketplace-brd.md) (`BRD-002`) & [02-jadded-epics-and-stories.md](./02-jadded-epics-and-stories.md) (`EPIC-00`–`EPIC-07`, `STORY-001`–`STORY-034`, Sprints 1–7)
- **Total Epics:** 3 (`EPIC-08` – `EPIC-10`)
- **Total Stories:** 11 (`STORY-035` – `STORY-045`)
- **Total Story Points:** 65
- **Planned Sprints:** 3 (`Sprint 10`, `Sprint 11`, `Sprint 12`) — renumbered on 24 Dec 2026, see notice below

> **Renumbering notice (24 Dec 2026).** The post-Sprint-7 audit found launch blockers, so **Sprints 8 and 9 are now launch-readiness sprints** (`STORY-046`–`062`). The Phase 2 stories in this document keep their IDs and acceptance criteria but move as follows:
> - **Sprint 10 (Trust & Retention):** `STORY-040`, `STORY-041` (+ new `STORY-063`–`068`).
> - **Sprint 11 (AI, Wave 1):** `STORY-035`–`039`.
> - **Sprint 12 (Chat, Swap, KYC, first monetization):** `STORY-042`–`045` (+ new `STORY-069`–`070`).
>
> The authoritative sprint plan is [04-jadded-sprints-8-12-roadmap-and-stories.md](./04-jadded-sprints-8-12-roadmap-and-stories.md).
>
> **Business-model change that overrides §1.1 below.** Launch is **fully free with listing limits**; paid plans stay in code behind a feature flag. Merchants remain but carry a "تاجر" badge, a lower limit than individuals, and no ranking priority. Revenue will open first with the single-listing boost for individuals — not with merchant subscriptions. Wherever this document says early revenue targets merchants or showrooms, that statement is superseded.
- **Platforms:** `.NET 10 API` (`API/`), `PostgreSQL / Neon` (`db/`), `Next.js 16 Web` (`Web/`), `Expo React Native Mobile` (`Mobile/`)

---

## 1. Strategic Guardrails & Lean Validation Budget

### 1.1 Non-Negotiable Business Model Boundaries
- **Direct-Contact, Zero-Commission Subscription Marketplace:** Jadded connects buyers and sellers directly and monetizes exclusively through **monthly seller subscriptions and geo-scoped Boosts**.
- **Explicitly Out of Scope (Permanently Rejected):**
  - **SMS OTP:** Never used. Authentication continues to rely on always-on **Email OTP** (for email/password signup) and DB feature-flagged **Meta WhatsApp OTP** (`Auth.RequireWhatsAppOtpOnFirstListing`).
  - **Buy Now, Pay Later (BNPL) / Installments:** Rejected.
  - **Moving, Shipping, or Logistics:** Rejected.
  - **Escrow / Platform-Held Buyer Payments:** Rejected. Jadded never holds product purchase funds or charges sales commission.
- **Launch Monetization Strategy (Alexandria First):** Keep `Subscriptions.LaunchPromoEnabled = true` to grant individual homeowners **3–5 free listings** during early Alexandria launch to compete against free Facebook Marketplace groups. Early revenue targets **Verified Merchants / Showrooms** and **Boosts**.

### 1.2 Lean Cost & AI Budget Architecture (`$10–$25 / month`)
- **Provider:** `OpenRouter` using low-cost Vision + JSON models (e.g., `google/gemini-2.0-flash-001` or configurable equivalent via `AI.VisionModel` / `AI.TextModel`).
- **Single Bundled AI Call:** To minimize token spend, photo analysis executes in **one single structured JSON call** returning:
  1. `autoFill` (suggested title, parent/subcategory slug, brand, Arabic/English description, visible condition notes)
  2. `fairPrice` (`Fair` | `SuspiciouslyLow` | `Overpriced`, suggested min/max EGP range, reasoning)
  3. `dealerRisk` (`0–100` probability of disguised commercial reseller + signals)
  4. `imageFraud` (boolean + flags: `Watermark`, `Screenshot`, `StockPhoto`, `LowQuality`, `DuplicateHash`, `MismatchCategory`)
- **Hard Cost Controls & Graceful Fallback:**
  - Maximum **3 AI analysis calls per user per day** (configurable via `AI.MaxAnalysesPerUserPerDay`).
  - Monthly soft budget cap (`AI.MonthlySoftCapUsd = 25.00`) tracked via estimated token cost in `ai_usage_logs`.
  - When OpenRouter times out, errors, is disabled via feature flag, or hits the monthly soft cap, listing submission seamlessly falls back to deterministic MVP rules (`STORY-017`) with zero user blockage.
- **Conservative Auto-Approve Policy:**
  - Every new user's **first listing** ALWAYS enters `PendingReview` (manual Admin review), regardless of AI output.
  - AI auto-approval applies **only** to established users (`>= 1` prior `Approved` listing) when `AI.AutoApproveEnabled = true` AND `priceFairness == Fair` AND `dealerRiskScore < 40` AND `imageFraudFlags` is empty AND `confidence >= 0.80`.

### 1.3 Runtime Feature Flags (`public.feature_flags`)
| Flag Key | Default Seed | Purpose |
| --- | :---: | --- |
| `AI.Enabled` | `false` | Master toggle for OpenRouter bundled listing analysis |
| `AI.AutoApproveEnabled` | `false` | Allows AI to auto-approve qualifying established-user listings |
| `AI.SmartSearchEnabled` | `false` | Enables Egyptian Arabic natural-language search parsing |
| `AI.VisionModel` | `google/gemini-2.0-flash-001` | Runtime-configurable OpenRouter vision model |
| `AI.TextModel` | `google/gemini-2.0-flash-001` | Runtime-configurable OpenRouter text model |
| `AI.MaxAnalysesPerUserPerDay` | `3` | Daily per-user AI call cap |
| `AI.MonthlySoftCapUsd` | `25` | Monthly soft spending guard (auto-fallback when reached) |
| `Video.Enabled` | `true` | Enables optional 20-second proof-of-work video upload |
| `Video.MaxDurationSeconds` | `20` | Hard max duration for proof-of-work videos |
| `Video.MaxFileSizeMb` | `15` | Hard max upload size for compressed videos |
| `Swap.Enabled` | `true` | Enables optional Swap / Trade-in listing flag and offers |
| `Kyc.Enabled` | `true` | Enables optional Individual KYC submission & Admin queue |

---

## 2. Official 3-Sprint Phase 2 Roadmap

| Sprint | Wave | Included Epics / Stories | Story Points | Primary Deliverable | Estimated Monthly Cost Impact |
| --- | :---: | --- | :---: | --- | --- |
| **Sprint 10** | Trust & Retention | `STORY-040`, `STORY-041` (+ new `STORY-063`–`068`) | **9** from this document | Saved Search Alerts, Post-Contact Seller Trust Score & Quick Ratings | `~$0/mo` |
| **Sprint 11** | Wave 1 | `EPIC-08` (`STORY-035`–`037`) + `EPIC-09` (`STORY-038`–`039`) | **30** | Bundled AI Auto-Fill/Fair Price/Dealer/Anti-Fraud, Conservative AI Auto-Approve + Admin AI Warnings, Egyptian Arabic Smart Search, 20s Proof-of-Work Video, Liquidation Bundles + Viral Share Card | `~$10–$25/mo` (OpenRouter) + R2 Free Tier (auto-purged videos) |
| **Sprint 12** | Wave 2 + 3 | `EPIC-10` (`STORY-042`, `STORY-044`–`045`) + `EPIC-09` (`STORY-043`) (+ new `STORY-069`–`070`) | **26** from this document | Privacy-First In-App Chat, Swap / Trade-in Mode, Optional Individual KYC & Admin KYC Queue | `~$0/mo` incremental |

```mermaid
flowchart LR
    S10["Sprint 10 (Trust & Retention)\nSaved Search Alerts\nSeller Trust Score"]
    S11["Sprint 11 (Wave 1 — 30 pts)\nAI Bundled Call + Auto-Approve\nSmart Search + 20s Video\nBundles"]
    S12["Sprint 12 (Wave 2 + 3 — 26 pts)\nIn-App Chat, Swap\nOptional KYC + Admin Queue"]
    S10 --> S11 --> S12
```

---

## 3. Data Model Extensions (Phase 2 PostgreSQL Entities)

- **`listing_ai_assessments`:** `Id`, `ListingId` (nullable FK until submitted), `UserId`, `DraftCorrelationId`, `Provider`, `Model`, `SuggestedTitle`, `SuggestedDescription`, `SuggestedCategoryId`, `SuggestedBrand`, `VisibleConditionNotes`, `PriceFairness` (`Fair`|`SuspiciouslyLow`|`Overpriced`), `SuggestedPriceMinEgp`, `SuggestedPriceMaxEgp`, `DealerRiskScore` (`0–100`), `DealerRiskReasonsJson`, `ImageFraudFlagsJson`, `Confidence` (`0.00–1.00`), `PromptTokens`, `CompletionTokens`, `EstimatedCostUsd`, `CreatedAt`.
- **`ai_usage_logs`:** `Id`, `UserId`, `Feature` (`listing_analyze`|`smart_search`), `Model`, `PromptTokens`, `CompletionTokens`, `EstimatedCostUsd`, `Succeeded`, `ErrorCode`, `CreatedAt`.
- **`listing_videos`:** `Id`, `ListingId` (unique FK -> `listings.id`), `StorageKey`, `Url`, `DurationSeconds`, `FileSizeBytes`, `MimeType`, `PurgeAfterAt` (nullable, set on `Sold`/`Expired`/`Deleted`), `PurgedAt`.
- **`listing_bundles` & `listing_bundle_items`:** `Id`, `SellerId`, `Title`, `Description`, `BundlePriceEgp` (nullable), `Status` (`Active`|`Archived`), `ShareClickCount`, `CreatedAt`, `UpdatedAt`; join table `(BundleId, ListingId)`.
- **`saved_searches`:** `Id`, `UserId`, `Name`, `QueryText`, `FiltersJson`, `DistrictId`, `RadiusKm`, `IsActive`, `LastMatchedAt`, `CreatedAt`, `UpdatedAt`.
- **`seller_reviews`:** `Id`, `ListingId`, `SellerId`, `ReviewerId`, `Score` (`1–5`), `ItemMatchesDescription` (bool), `PriceWasAccurate` (bool), `MetOnTime` (bool), `Comment` (optional, max 300 chars), `CreatedAt`. Unique index on `(ListingId, ReviewerId)`.
- **`chat_conversations` & `chat_messages`:** Conversations keyed by `(ListingId, BuyerId, SellerId)`; messages store `Id`, `ConversationId`, `SenderId`, `Body`, `IsRead`, `ReadAt`, `CreatedAt`.
- **`swap_offers`:** `Id`, `TargetListingId`, `OfferedListingId`, `ProposerId`, `CashDifferenceEgp` (nullable signed decimal), `Note`, `Status` (`Pending`|`Accepted`|`Declined`|`Withdrawn`), `CreatedAt`.
- **`kyc_requests`:** `Id`, `UserId`, `IdFrontStorageKey` (private prefix), `IdBackStorageKey` (private prefix), `SelfieStorageKey` (private prefix), `Status` (`Pending`|`Approved`|`Rejected`), `AdminNote`, `ReviewedByAdminId`, `ReviewedAt`, `MediaPurgeAfterAt`, `MediaPurgedAt`, `CreatedAt`.
- **`users` (extended):** `IsIdentityVerified` (bool), `IdentityVerifiedAt`, `HidePhoneUseChatOnly` (bool).
- **`listings` (extended):** `AcceptsSwap` (bool), `SwapWishText` (nullable string).

---

## 4. Epics & User Stories (Sprints 8–10)

## `EPIC-08`: AI Listing Intelligence, Smart Moderation & Search
**Business Goal:** Reduce listing creation time to under 30 seconds, automate low-risk moderation safely within a `$10–$25/month` OpenRouter budget, detect disguised dealers and fraudulent photos, and allow Egyptian Arabic natural-language search.

### `STORY-035`: Bundled AI Listing Assistant (Auto-Fill + Fair Price + Dealer Risk + Anti-Fraud in 1 Call)
- **Sprint:** Sprint 11 (Wave 1) | **Priority:** High | **Story Points:** 8 | **Labels:** `ai`, `db`, `api`, `web`, `mobile`
- **As a** seller listing a household item on Jadded
- **I want to** upload 3–8 real photos and let AI suggest the title, category, brand, description, and visible condition notes while evaluating fair price, dealer risk, and image authenticity in a single call
- **So that** I publish accurately in seconds without typing long descriptions, and Jadded controls AI cost strictly
- **Acceptance Criteria:**
  1. **Given** `AI.Enabled = true`, an authenticated seller uploads 3–8 photos, and has `< AI.MaxAnalysesPerUserPerDay` (default `3`) analyses today, **When** they call `POST /api/v1/listings/ai-analyze` (with optional `priceEgp` and `categoryId`), **Then** the API executes **exactly one** OpenRouter Vision JSON request returning `suggestedTitle`, `suggestedDescription`, `suggestedCategoryId`, `suggestedBrand`, `visibleConditionNotes`, `priceFairness`, `suggestedPriceRangeEgp`, `dealerRiskScore`, `dealerRiskReasons`, `imageFraudFlags`, and `confidence`, and persists the record in `listing_ai_assessments` + `ai_usage_logs`.
  2. **Given** a seller reaches their daily limit (`3/day`), **When** they request another AI analysis, **Then** the API returns HTTP `429` `AI_DAILY_LIMIT_REACHED` while still allowing normal manual listing submission.
  3. **Given** the monthly estimated spend in `ai_usage_logs` reaches `AI.MonthlySoftCapUsd` OR OpenRouter times out/errors OR `AI.Enabled = false`, **When** called, **Then** the API returns HTTP `503` `AI_TEMPORARILY_UNAVAILABLE` (localized AR/EN message) and the client smoothly continues manual authoring with zero blocking.
  4. **Given** the seller saves the listing referencing the returned `assessmentId`, **When** `POST /api/v1/listings` executes, **Then** the stored assessment links to the new `ListingId` without triggering a second AI call.
  5. **Given** Web and Mobile authoring screens, **When** AI suggestions return, **Then** all suggested fields are clearly labeled as editable drafts so the seller always confirms before submitting.
- **Technical Tasks:**
  - [ ] DB: Migration for `listing_ai_assessments`, `ai_usage_logs`, and `AI.*` feature flags
  - [ ] API: `OpenRouterListingAnalyzer` (using `dotnet-ai-openrouter`), JSON schema validator, daily cap & soft budget guard, `POST /api/v1/listings/ai-analyze`, xUnit tests with mocked HTTP client
  - [ ] Web & Mobile: "Fill with AI / اقترح البيانات بالـ AI" button, loading shimmer, editable suggestion preview, and remaining daily count indicator

### `STORY-036`: Conservative AI Moderation Routing & Admin AI Risk Badges
- **Sprint:** Sprint 11 (Wave 1) | **Priority:** High | **Story Points:** 5 | **Labels:** `ai`, `api`, `web`
- **As a** Platform Admin
- **I want** listings from established users to auto-approve only when AI confirms fair pricing, low dealer risk, clean images, and `>= 80%` confidence, while flagging risky listings with clear badges in the Admin Moderation Queue
- **So that** trustworthy items go live immediately while I focus manual review time on real risk
- **Acceptance Criteria:**
  1. **Given** a newly registered seller with `0` prior `Approved` listings, **When** they submit a listing with any AI score, **Then** the listing **always** enters `PendingReview` (first-listing rule takes absolute precedence).
  2. **Given** an established seller (`>= 1` prior `Approved` listing), `AI.AutoApproveEnabled = true`, and a linked assessment where `priceFairness == Fair`, `dealerRiskScore < 40`, `imageFraudFlags` is empty, and `confidence >= 0.80`, **When** submitted, **Then** status transitions directly to `Approved` (unless category `ForceAdminReview == true`).
  3. **Given** an established seller submits a listing where `priceFairness != Fair` OR `dealerRiskScore >= 40` OR `imageFraudFlags` is non-empty OR `confidence < 0.80`, **When** submitted, **Then** status becomes `PendingReview` and the Admin Moderation Queue displays localized risk badges (`سعر غير منطقي` / `احتمال تاجر` / `صورة مشبوهة`) plus the AI reasoning summary.
  4. **Given** no linked AI assessment exists (fallback, cap reached, or disabled), **When** submitted, **Then** `ListingModerationPolicy` evaluates deterministic MVP rules (`STORY-017`) cleanly.
- **Technical Tasks:**
  - [ ] API: Extend `ListingModerationPolicy` with AI decision rules + extend Admin Moderation Queue DTO with AI risk summary + unit test matrix
  - [ ] Web: Admin Moderation Queue `DataTable` badges & AI inspection panel inside the review drawer

### `STORY-037`: Egyptian Arabic Natural-Language Smart Search
- **Sprint:** Sprint 11 (Wave 1) | **Priority:** Medium | **Story Points:** 5 | **Labels:** `ai`, `api`, `web`, `mobile`
- **As a** buyer searching on Jadded
- **I want to** type a natural Egyptian Arabic query like *"غسالة أوتوماتيك نظيفة تحت 8 آلاف في سموحة"*
- **So that** the app automatically translates my intent into structured category, condition, price, and district filters
- **Acceptance Criteria:**
  1. **Given** `AI.SmartSearchEnabled = true`, **When** a buyer submits a natural-language query to `POST /api/v1/listings/smart-search`, **Then** a lightweight text-only OpenRouter call (or in-memory/distributed cache hit for normalized identical queries) returns structured filter JSON (`categoryId`, `condition`, `minPriceEgp`, `maxPriceEgp`, `districtId`, `keywords`) and applies them to the discovery feed.
  2. **Given** structured filters are applied, **When** rendered in Web or Mobile, **Then** removable Filter Chips display what the AI understood so the buyer can adjust any filter in one tap.
  3. **Given** identical normalized queries arrive within the cache TTL, **When** processed, **Then** zero additional OpenRouter calls are made.
  4. **Given** `AI.SmartSearchEnabled = false`, budget cap reached, or OpenRouter failure, **When** searching, **Then** standard keyword search executes transparently with HTTP `200`.
- **Technical Tasks:**
  - [ ] API: `SmartSearchQueryParser` + query caching + `POST /api/v1/listings/smart-search` + fallback tests
  - [ ] Web & Mobile: Smart search chip bar synced with `nuqs` URL params (Web) and filter state (Mobile)

---

## `EPIC-09`: Proof-of-Work Media, Liquidation Bundles, Alerts & Swap Growth
**Business Goal:** Eliminate buyer skepticism with short working videos, turn Facebook neighborhood groups into a viral acquisition channel, improve buyer retention with alerts, and unlock cash-saving Swap deals.

### `STORY-038`: Proof-of-Work Video Upload (Max 20 Seconds) & Auto-Purge Job
> **Superseded (24 Dec 2026):** moved to **Sprint 9** and simplified (one video, 30 seconds, 25 MB, powered-appliance categories only). The authoritative text is in [04-jadded-sprints-8-12-roadmap-and-stories.md](./04-jadded-sprints-8-12-roadmap-and-stories.md), section 5. The text below is kept for history.
- **Sprint:** Sprint 11 (Wave 1) | **Priority:** High | **Story Points:** 8 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** buyer inspecting a used appliance
- **I want to** watch an optional short video (up to 20 seconds) proving the appliance actually powers on and works
- **So that** I can trust the listing before spending time and money visiting the seller
- **Acceptance Criteria:**
  1. **Given** `Video.Enabled = true`, **When** a seller uploads an MP4/WebM video via `POST /api/v1/listings/video`, **Then** the API validates `MIME/magic bytes`, `DurationSeconds <= 20` (`Video.MaxDurationSeconds`), and `FileSizeBytes <= 15 MB` (`Video.MaxFileSizeMb`), rejecting invalid files with HTTP `422` `VIDEO_LIMIT_EXCEEDED`.
  2. **Given** a listing has an attached video, **When** rendered in discovery cards and detail pages, **Then** cards display a `Working Video / فيديو تشغيل` badge and the detail screen plays the video cleanly on Web and Mobile.
  3. **Given** a listing becomes `Sold`, `Expired`, or soft-deleted, **When** the Hangfire purge job runs after the grace period (`+30 days`), **Then** the video file is deleted from Cloudflare R2 and `PurgedAt` is recorded to keep storage costs minimal.
- **Technical Tasks:**
  - [ ] DB: Migration for `listing_videos` + `Video.*` feature flags
  - [ ] API: Validated R2 video upload endpoint + Hangfire video purge recurring job + tests
  - [ ] Web & Mobile: Video picker/recorder (duration check client-side before upload), compressed player, and `Working Video` badge

### `STORY-039`: Apartment Liquidation / Move-Out Bundles & Viral Share Card
- **Sprint:** Sprint 11 (Wave 1) | **Priority:** Medium | **Story Points:** 4 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** homeowner moving out or upgrading multiple items
- **I want to** group 2–10 of my active listings into a single "Move-Out Bundle / تصفية شقة" with a shareable card for Facebook/WhatsApp groups
- **So that** I can sell everything faster while bringing neighborhood buyers directly into Jadded
- **Acceptance Criteria:**
  1. **Given** a seller owns at least 2 `Approved` listings, **When** they call `POST /api/v1/bundles` with a `title`, optional `bundlePriceEgp`, and `listingIds` (2–10), **Then** a public bundle page (`/bundles/{id}`) is created displaying all items, total individual price vs bundle price, and seller badge.
  2. **Given** any user clicks "Share to Group / شارك في جروب منطقتك", **When** opened on WhatsApp or Facebook, **Then** rich OpenGraph preview metadata renders (title, item count, district, bundle price, Jadded branding) and `ShareClickCount` increments on referral visit.
- **Technical Tasks:**
  - [ ] DB: Migration for `listing_bundles` and `listing_bundle_items`
  - [ ] API: Bundle CRUD + public detail + share-click tracking endpoint
  - [ ] Web & Mobile: Bundle builder UI + public `/bundles/[id]` route with dynamic OpenGraph metadata

### `STORY-040`: Saved Search Alerts (Push & Email — No SMS)
- **Sprint:** Sprint 10 (Trust & Retention) | **Priority:** Medium | **Story Points:** 4 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** buyer hunting for a specific item nearby
- **I want to** save my current search filters and receive an instant Push/Email alert when a matching listing is approved in my area
- **So that** I can contact the seller first without checking the app manually every day
- **Acceptance Criteria:**
  1. **Given** an authenticated user has `< 5` active saved searches, **When** they call `POST /api/v1/saved-searches`, **Then** the search is persisted; attempting a 6th returns HTTP `403` `SAVED_SEARCH_LIMIT_EXCEEDED`.
  2. **Given** a listing transitions to `Approved` (manual or AI auto-approve), **When** the background matcher job runs, **Then** matching users receive an In-App + Expo Push / Email notification linking directly to the new listing (zero SMS).
  3. **Given** a user disables or deletes a saved search, **When** future listings match, **Then** no alerts are sent.
- **Technical Tasks:**
  - [ ] DB: Migration for `saved_searches`
  - [ ] API: Saved search CRUD + Hangfire/event matcher job reusing existing `IEmailSender` & Expo Push
  - [ ] Web & Mobile: "Save This Search / احفظ البحث" button + Saved Searches management screen

### `STORY-043`: Swap / Trade-In Mode (`يقبل البدل`)
- **Sprint:** Sprint 12 (Wave 2) | **Priority:** Low | **Story Points:** 6 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** homeowner upgrading an appliance or furniture piece
- **I want to** mark my listing as `Accepts Swap` and describe what I would trade for (with optional cash difference)
- **So that** I can close deals even when buyers prefer trading instead of paying full cash
- **Acceptance Criteria:**
  1. **Given** `Swap.Enabled = true`, **When** a seller toggles `acceptsSwap = true` and enters `swapWishText` on a listing, **Then** the listing displays a `يقبل البدل / Swap` badge and appears when filtering `acceptsSwap=true`.
  2. **Given** an authenticated buyer owns an `Approved` listing, **When** they submit `POST /api/v1/listings/{id}/swap-offers` with `offeredListingId` and optional signed `cashDifferenceEgp`, **Then** the seller receives a Push/In-App notification and can `Accept` or `Decline` the offer (without platform-handled cash collection).
- **Technical Tasks:**
  - [ ] DB: Migration adding `accepts_swap`/`swap_wish_text` on `listings` + `swap_offers` table
  - [ ] API: Swap filter + offer CRUD/respond endpoints + tests
  - [ ] Web & Mobile: Listing form toggle, filter chip, and Swap Offer modal

---

## `EPIC-10`: Community Trust Score, In-App Chat & Optional Individual KYC
**Business Goal:** Build defensible peer-to-peer trust and user privacy inside Jadded while keeping listing onboarding frictionless and operating costs near zero.

### `STORY-041`: Post-Contact Seller Trust Score & Quick Ratings
- **Sprint:** Sprint 10 (Trust & Retention) | **Priority:** High | **Story Points:** 5 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** buyer deciding whether to visit a seller
- **I want to** view a seller's reliability score based on real past interactions and rate sellers I contacted
- **So that** honest homeowners stand out and misleading sellers lose trust quickly
- **Acceptance Criteria:**
  1. **Given** an authenticated buyer previously revealed contact (`contact-reveal`) OR sent a chat message on a listing, **When** they submit `POST /api/v1/listings/{id}/reviews` with `score` (`1–5`), `itemMatchesDescription`, `priceWasAccurate`, and `metOnTime`, **Then** the review persists and the seller's aggregate trust score updates (one review per `(ListingId, ReviewerId)` — duplicate returns HTTP `409` `DUPLICATE_REVIEW`).
  2. **Given** a seller has `>= 1` review, **When** rendered on listing cards and seller profiles, **Then** a concise localized Trust Badge displays (e.g., `موثوق جداً 96% — 12 تقييم`).
  3. **Given** a seller attempts to review their own listing, **When** submitted, **Then** API returns HTTP `403` `CANNOT_REVIEW_OWN_LISTING`.
- **Technical Tasks:**
  - [ ] DB: Migration for `seller_reviews`
  - [ ] API: Create review + seller aggregate query + anti-self/duplicate guards + tests
  - [ ] Web & Mobile: Trust Score badge + post-contact Quick Rating bottom sheet/modal

### `STORY-042`: Privacy-First In-App Chat & "Chat Only" Phone Option
- **Sprint:** Sprint 12 (Wave 2) | **Priority:** High | **Story Points:** 10 | **Labels:** `db`, `api`, `web`, `mobile`
- **As a** buyer or seller (especially privacy-conscious users)
- **I want to** negotiate directly inside Jadded without revealing my personal phone number unless I choose to
- **So that** my privacy is protected and Jadded Admin can review chat logs if a user reports fraud
- **Acceptance Criteria:**
  1. **Given** an authenticated buyer views a listing, **When** they click "Message Seller / راسل البائع", **Then** a conversation keyed by `(ListingId, BuyerId, SellerId)` opens and sends text messages persisted in `chat_messages` with unread counters and Expo Push notifications.
  2. **Given** a seller enables `HidePhoneUseChatOnly = true` in their profile settings, **When** buyers view their listing, **Then** only In-App Chat is shown and the phone/WhatsApp reveal endpoint returns HTTP `403` `SELLER_CHAT_ONLY`.
  3. **Given** a user clicks "Report Conversation", **When** submitted, **Then** the report enters the Admin Abuse Reports Queue with linked conversation context for investigation.
  4. **Given** cost constraints, **When** delivering real-time updates, **Then** the implementation uses lightweight SignalR/in-process hubs or smart polling without paid third-party chat SaaS.
- **Technical Tasks:**
  - [ ] DB: Migration for `chat_conversations`, `chat_messages`, and `users.hide_phone_use_chat_only`
  - [ ] API: Chat REST endpoints + lightweight real-time hub/push notification + privacy & report guards
  - [ ] Web & Mobile: Conversations inbox, message thread UI, unread badge, and profile privacy toggle

### `STORY-044`: Optional Individual KYC Verification (`National ID + Selfie` — Zero Friction to Post)
- **Sprint:** Sprint 12 (Wave 3) | **Priority:** Medium | **Story Points:** 6 | **Labels:** `db`, `api`, `web`, `mobile`
- **As an** individual seller who wants buyers to trust me faster
- **I want to** optionally submit my Egyptian National ID (front/back) and a selfie to earn a `Verified Individual / فرد موثّق` badge
- **So that** I close sales faster while non-verified sellers can still post normally with zero forced friction
- **Acceptance Criteria:**
  1. **Given** `Kyc.Enabled = true`, **When** an unverified user creates a listing, **Then** submission succeeds normally (KYC is strictly **optional**, never a posting blocker).
  2. **Given** a user submits `POST /api/v1/kyc/requests` with `idFront`, `idBack`, and `selfie` images, **When** uploaded, **Then** files are stored under a **private R2 prefix** (`private/kyc/...`) never exposed publicly, accessible only to Admins via short-lived signed URLs.
  3. **Given** an Admin approves or rejects a KYC request, **When** `7 days` pass (`MediaPurgeAfterAt`), **Then** a Hangfire background job permanently deletes all 3 ID/selfie files from R2 and records `MediaPurgedAt` while preserving only `IsIdentityVerified = true` / `IdentityVerifiedAt` (data minimization).
- **Technical Tasks:**
  - [ ] DB: Migration for `kyc_requests` + `users.is_identity_verified`/`identity_verified_at` + `Kyc.Enabled` flag
  - [ ] API: Private R2 upload handler + signed Admin URL helper + 7-day auto-purge Hangfire job + tests
  - [ ] Web & Mobile: Optional "Verify Your Identity / وثّق هويتك" profile flow + `فرد موثّق` badge on listings/profiles

### `STORY-045`: Admin KYC Verification Queue (`DataTable`)
- **Sprint:** Sprint 12 (Wave 3) | **Priority:** Medium | **Story Points:** 4 | **Labels:** `api`, `web`
- **As a** Platform Admin
- **I want to** review pending Individual KYC requests manually in a secure `DataTable` with Approve/Reject actions and audit logging
- **So that** Jadded grants the `فرد موثّق` badge at zero third-party vendor cost until transaction volume justifies an automated KYC provider
- **Acceptance Criteria:**
  1. **Given** an `Admin` opens `/admin/kyc`, **When** loaded, **Then** pending requests list in a `DataTable<TData>` and clicking a row displays the front/back ID and selfie via short-lived signed URLs (HTTP `403` for non-Admin roles).
  2. **Given** Admin clicks `Approve`, **When** committed, **Then** `User.IsIdentityVerified = true`, audit log records `AdminId` + timestamp, `MediaPurgeAfterAt = now + 7 days`, and user receives Push + Email confirmation.
  3. **Given** Admin clicks `Reject` with a mandatory reason, **When** committed, **Then** `KycRequest.Status = Rejected`, `MediaPurgeAfterAt = now + 7 days`, and user receives the localized rejection reason.
- **Technical Tasks:**
  - [ ] API: `/api/v1/admin/kyc` list, approve, and reject endpoints with `[Authorize(Roles = "Admin")]` and audit logging
  - [ ] Web: `/admin/kyc` page using shared `DataTable<TData>` and secure review drawer

---

## 5. Standardized Phase 2 Error Codes

| Error Code | HTTP | Trigger |
| --- | :---: | --- |
| `AI_DAILY_LIMIT_REACHED` | `429` | User exceeded `AI.MaxAnalysesPerUserPerDay` (default `3`) |
| `AI_TEMPORARILY_UNAVAILABLE` | `503` | `AI.Enabled = false`, soft budget cap hit, or OpenRouter failure (client falls back to manual) |
| `VIDEO_LIMIT_EXCEEDED` | `422` | Uploaded proof-of-work video exceeds `20s` duration or `15 MB` size |
| `SAVED_SEARCH_LIMIT_EXCEEDED` | `403` | User exceeded `5` active saved searches |
| `DUPLICATE_REVIEW` | `409` | User already reviewed the target listing |
| `CANNOT_REVIEW_OWN_LISTING` | `403` | Seller attempts to review their own listing |
| `SELLER_CHAT_ONLY` | `403` | Buyer requests phone/WhatsApp reveal for a seller with `HidePhoneUseChatOnly = true` |
| `SWAP_OFFER_INVALID` | `422` | Swap offer targets a listing with `AcceptsSwap = false` or an unapproved offered listing |
| `KYC_ALREADY_PENDING_OR_VERIFIED` | `409` | User submits a new KYC request while already pending or verified |
| `KYC_NOTE_REQUIRED` | `422` | Admin rejects a KYC request without a reason |
