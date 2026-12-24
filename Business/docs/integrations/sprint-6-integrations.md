# Sprint 6 — External Integrations & Credentials Briefing

- **Sprint:** Sprint 6 (`STORY-021`, `STORY-022`, `STORY-023`, `STORY-024`, `STORY-029`)
- **Prepared by:** `integrations-engineer` (Stage 7)
- **Target Audience:** `@i-radi`
- **Security Rule:** This document contains **zero real secrets**. Store all keys in GitHub Secrets/Variables, Google Cloud Secret Manager, or Expo EAS Environment Variables.

---

## Executive Summary

**Zero new paid external API keys or third-party vendor accounts are required for Sprint 6 ($0).**

Sprint 6 adds **three configuration values** (no secrets) that all hold the same thing — the public address of the Web app — plus one optional tuning value. Until they are set, shared links, WhatsApp pre-filled messages, and link previews point at a placeholder or at `localhost`.

---

## 1. Public Web Address (Needed now)

### 1.1 What & Why
- **Stories:** `STORY-024` (the pre-filled WhatsApp message carries the listing link) and `STORY-029` (share links and OpenGraph previews).
- The API, Web, and Mobile apps each build `{web address}/listings/{id}`, so all three must agree on the address.

### 1.2 Configuration

| Variable | Used by | Where it goes | Default if unset |
| :--- | :--- | :--- | :--- |
| `PublicWeb__BaseUrl` | API (`RevealListingContactHandler` — WhatsApp message link) | GitHub Variable `CLOUDRUN_API_ENV_VARS` (appended to the Cloud Run API env vars by `production-cd.yml`) | `https://jadded.eg` from `appsettings.json` — **an assumed domain; confirm or override** |
| `SITE_URL` | Web (`src/lib/site-url.ts` — `og:url`, `og:image`, canonical link) | Cloud Run Web service env var. `production-cd.yml` does **not** pass it yet; add it to the Web `ENV_VARS` line or set it on the service | Derived from the request `Host` / `X-Forwarded-Host` header |
| `EXPO_PUBLIC_WEB_URL` | Mobile (`lib/utils/listing-display.ts` — shared links) | Expo EAS environment variable (or `eas.json` build profile `env`). Not set anywhere yet | `http://localhost:3000` — **shared links from a store build would be broken** |

Use the same value for all three, with no trailing slash (for example the production Cloud Run Web URL or the custom domain once it is mapped).

### 1.3 Smoke Test Checklist
- [ ] Signed in as a buyer, tap WhatsApp on an approved listing: the pre-filled message ends with a working `/listings/{id}` link on the real domain.
- [ ] Paste a listing link into WhatsApp: the preview shows the cover photo, the title, and the EGP price.
- [ ] Share a listing from the Mobile app: the link opens the Web listing page, not `localhost`.

### 1.4 Cost & Risk
- **Cost:** $0.
- **Degradation if missing:** contact reveal and sharing still work, but links point at the wrong host.

---

## 2. Neon Postgres Migration (`0010_discovery_favorites_and_subscription_plans.sql`)

### 2.1 What & Why
- Adds `featured_until`, `view_count`, `phone_click_count`, `whatsapp_click_count` to `listings`.
- Creates `listing_favorites`, `subscription_plans` (seeded with `starter`, `home_refresh`, `full_move`, `pro_unlimited`), and `user_subscriptions`.
- Plan priority was pulled forward from Sprint 7 so the feed can rank by `PriorityWeight`. There are no plan endpoints, checkout, or quota changes yet; a subscription row can only be created directly in the database until Sprint 7.
- Applied automatically at API startup (`Migrations__Enabled=true`, `DIRECT_DATABASE_URL`), same as earlier migrations.
- **Not yet executed against a real PostgreSQL** during development (unit tests only); watch the first deployment's startup log.

### 2.2 Smoke Test Checklist
- [ ] API starts cleanly after deploy and `subscription_plans` contains 4 rows.
- [ ] `GET /api/listings` returns approved Alexandria listings for a guest.
- [ ] Opening a listing as a non-owner increases `view_count`.

### 2.3 Open product question
- `pro_unlimited` is seeded with `listing_duration_days = 30` because the BRD states 30 / 45 / 45 for the other three plans and nothing for this one. Confirm the intended value before Sprint 7 exposes plans.

---

## 3. Runtime Tuning Note (Optional)

- `RateLimit__ContactRevealPermitsPerHour` (default `30`): contact reveals allowed per signed-in user per hour. Change via `CLOUDRUN_API_ENV_VARS`; no code change needed.

---

## 4. Next Sprint Preview (Sprint 7)

- **Paymob** (and/or optional **Kashier**) merchant accounts for subscription checkout and webhooks (`STORY-026`).
- **InstaPay / Vodafone Cash** receiving details for manual transfers (`STORY-027`) — business details, not API keys.
- Optional **Meta WhatsApp Business API** for the feature-flagged WhatsApp OTP (`STORY-006`).

---

## 5. Sprint Status Table (`Needed now | Needed next Sprint | Optional`)

| Integration / Account | Purpose | Sprint | Status |
| :--- | :--- | :--- | :--- |
| **New External Paid APIs** | Discovery, contact reveal, favorites | Sprint 6 | **None required ($0)** |
| **`PublicWeb__BaseUrl` (API)** | Listing link in the WhatsApp message | Sprint 6 | **Needed now** |
| **`SITE_URL` (Web)** | OpenGraph / canonical absolute URLs | Sprint 6 | **Needed now** *(falls back to request host)* |
| **`EXPO_PUBLIC_WEB_URL` (Mobile)** | Shared listing links | Sprint 6 | **Needed now** *(before the next EAS build)* |
| **Neon Postgres (`0010_…`)** | Counters, favorites, plans | Sprint 6 | **Needed now** *(auto-applied)* |
| **`RateLimit__ContactRevealPermitsPerHour`** | Tune contact-reveal limit | Sprint 6 | **Optional** |
| **Paymob / Kashier** | Paid subscriptions & Boosts | Sprint 7 | **Needed next Sprint** |
| **Meta WhatsApp Business API** | Feature-flagged WhatsApp OTP (`STORY-006`) | Sprint 7 | **Needed next Sprint (optional)** |
