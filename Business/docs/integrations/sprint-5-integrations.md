# Sprint 5 — External Integrations & Credentials Briefing

- **Sprint:** Sprint 5 (`STORY-017`, `STORY-018`, `STORY-019`, `STORY-020`)
- **Prepared by:** `integrations-engineer` (Stage 7)
- **Target Audience:** `@i-radi`
- **Security Rule:** This document contains **zero real secrets**. Store all keys in GitHub Secrets/Variables, Google Cloud Secret Manager, or Expo EAS Environment Variables.

---

## Executive Summary

**Zero new paid external API keys or third-party vendor accounts are required for Sprint 5 ($0).**

1. **Deterministic Moderation (`STORY-017`):** `ListingModerationPolicy.cs` uses **deterministic, DB-driven rules** only (category `MinimumPriceEgp`, `RequiresConditionCard`, photo counts, and pricing/condition checks). **OpenRouter AI is NOT required** in Sprint 5 (AI-assisted moderation is deferred to Phase 2 per BRD §3.2).
2. **Moderation & Auto-Hide Emails (`STORY-018`, `STORY-019`, `STORY-020`):** `ListingNotificationDispatcher.cs` sends seller notifications (`NeedsRevision`, `Rejected`, `SuspendedByReports`) via Sprint 2's existing **`IEmailSender`** (`Resend` or `Brevo SMTP` — $0 free tiers).
3. **Database Migration (`0008_listing_reports.sql`):** Applies automatically at API startup via `Migrations__Enabled=true` and `DIRECT_DATABASE_URL`, creating `listing_reports` and seeding `Moderation.AutoHideReportThreshold`.

---

## 1. Moderation Notifications (Reusing Sprint 2 `IEmailSender`)

### 1.1 What & Why
- **Stories:** `STORY-018` (`NeedsRevision` & `Rejected` seller emails), `STORY-019` (`SuspendedByReports` auto-hide notification), `STORY-020` (seller resubmission & admin queue lifecycle).
- **Environments:** Development (`Email:Provider = "log"`), Staging & Production (`Email:Provider = "resend"` or `"smtp"`).

### 1.2 Accounts & Configuration
- **No new account needed:** Reuses the **Resend** (3,000 emails/mo, 100/day free) or **SMTP** (e.g. Brevo 300/day free) credentials configured in Sprint 2 (`Business/docs/integrations/sprint-2-integrations.md`).
- **Env / Secret Keys (already documented in Sprint 2):**
  - `Email__Provider` (`resend` or `smtp`)
  - `Email__From` (`Jadded <no-reply@jadded.eg>`)
  - `Email__ResendApiKey` *(or `RESEND_API_KEY`)* / `Email__Smtp__*`

### 1.3 Smoke Test Checklist
- [ ] **Local Dev (`Provider=log`):** Reject or request revision on a listing via Admin Moderation; verify localized notification email payload is logged in API console.
- [ ] **Production/Staging:** Submit a listing, trigger `NeedsRevision` or `3` buyer reports (`SuspendedByReports`), and confirm the seller inbox receives the email.

### 1.4 Cost & Risk
- **Cost:** $0/month additional cost (shared within Sprint 2 email free tier).
- **Degradation if missing:** If `Email__ResendApiKey` / `Email__Smtp__Host` is missing in Production, `ListingNotificationDispatcher` email delivery fails when sending seller moderation alerts.

---

## 2. Neon Postgres Migration (`0008_listing_reports.sql`)

### 2.1 What & Why
- **Story:** `STORY-019` (Buyer listing reporting & automatic hide threshold).
- **Schema:** Creates `public.listing_reports` (unique per `(listing_id, reporter_id)` where `is_deleted = false`) and seeds `public.app_settings` with:
  - `key = 'Moderation.AutoHideReportThreshold'`
  - `value_json = '{"value":3}'::jsonb`
- **Wiring Verified:** `.github/workflows/production-cd.yml` sets `Migrations__Enabled=true` and mounts `DIRECT_DATABASE_URL:latest` (unpooled Neon endpoint) used by `DatabaseMigrator`.

### 2.2 Smoke Test Checklist
- [ ] Confirm `0008_listing_reports.sql` is applied on startup and `app_settings` contains `Moderation.AutoHideReportThreshold`.
- [ ] Verify 3 distinct buyer reports on an `Active` listing transition it to `SuspendedByReports` automatically.

---

## 3. Runtime Tuning Note (`Moderation.AutoHideReportThreshold`)

To tune the auto-hide report threshold in Production/Staging **without redeploying or changing code**, update the `app_settings` row directly in Neon Postgres (or via SQL):

```sql
UPDATE public.app_settings
SET value_json = '{"value":5}'::jsonb,
    updated_at = now()
WHERE key = 'Moderation.AutoHideReportThreshold';
```

`CreateListingReportHandler` reads this setting dynamically per request (falling back to `3` if missing or invalid).

---

## 4. Next Sprint Preview (Sprint 6 — Public Soft Launch & Sprint 7)

- **Sprint 6 (`EPIC-06`: `STORY-021`, `022`, `023`, `024`, `029`):**
  - Also requires **zero new paid external API keys ($0)**.
  - Proximity feed & `IndividualsOnly` filters run in **Neon Postgres**, listing photos serve from **Cloudflare R2** (Sprint 4), and buyer-to-seller contact uses **`https://wa.me/20...` deep links** (free, no WhatsApp Business API key needed).
- **Sprint 7 (`EPIC-07`: `STORY-025`–`028` + `STORY-006`):**
  - Will introduce **Paymob** (and/or optional **Kashier**) for paid subscriptions & 7-day Boosts, plus optional **Meta WhatsApp Business API** for feature-flagged WhatsApp OTP (`STORY-006`).

---

## 5. Sprint Status Table (`Needed now | Needed next Sprint | Optional`)

| Integration / Account | Purpose | Sprint | Status |
| :--- | :--- | :--- | :--- |
| **New External Paid APIs** | Deterministic moderation & reports | Sprint 5 | **None required ($0)** |
| **Sprint 2 Email (`Resend` / `SMTP`)** | `NeedsRevision`, `Rejected`, `SuspendedByReports` emails | Sprint 5 | **Needed now** *(already configured in Sprint 2)* |
| **Neon Postgres (`0008_listing_reports.sql`)** | `listing_reports` table + `Moderation.AutoHideReportThreshold` | Sprint 5 | **Needed now** *(auto-applied)* |
| **`app_settings` Threshold Tuning** | Adjust `Moderation.AutoHideReportThreshold` at runtime | Sprint 5 | **Optional** |
| **Sprint 6 Public Soft Launch** | Proximity feed, R2 media, `wa.me/20...` deep links | Sprint 6 | **Needed next Sprint (zero new keys, $0)** |
| **Paymob / Kashier** | Paid subscriptions & 7-day Boosts (`STORY-027`) | Sprint 7 | **Needed later (Sprint 7)** |
| **Meta WhatsApp Business API** | Feature-flagged WhatsApp OTP (`STORY-006`) | Sprint 7 | **Needed later (Sprint 7, optional)** |
| **OpenRouter AI** | AI-assisted moderation (BRD §3.2 Phase 2) | Phase 2 | **Optional / Deferred** |
