# Sprint 7 — External Integrations & Credentials Briefing

- **Sprint:** Sprint 7 (`STORY-025`, `STORY-026`, `STORY-027`, `STORY-028`, `STORY-006`)
- **Prepared by:** `integrations-engineer` (Stage 7)
- **Target Audience:** `@i-radi`
- **Security Rule:** This document contains **zero real secrets**. Store all keys in GitHub Secrets/Variables, Google Cloud Secret Manager, or Expo EAS Environment Variables.
- **Source note:** provider steps below describe what the code expects. Provider dashboards change; confirm each step against the provider's current official documentation before relying on it.

---

## Executive Summary

Sprint 7 is the first sprint that needs real third-party accounts. In order of urgency:

1. **Manual payments (InstaPay / Vodafone Cash)** work with **no external account**: enter the receiving details in the Admin Portal and they are live.
2. **Online payments (Paymob and/or Kashier)** need merchant accounts and **one sandbox payment per provider before go-live**: the webhook signature checks follow each provider's published documentation but have not been run against a real callback (see section 2.4).
3. **Push notifications** need a **new EAS build** plus Android FCM credentials.
4. **WhatsApp OTP** is off by default and needs a Meta WhatsApp Business account and an approved template before the flag is switched on.
5. **Background jobs:** Production runs with `Jobs__Enabled=false`, so subscription expiry and 3-day reminder notifications are not sent until jobs are enabled. Entitlement itself does not depend on the job.

---

## 1. Manual Payments — InstaPay / Vodafone Cash (Needed now, $0)

### 1.1 What & Why
- **Story:** `STORY-027`. Sellers see the receiving details, transfer outside the app, then upload a screenshot and reference number. An Admin approves or rejects in **Admin → Manual Payments**.

### 1.2 Configuration (no secrets, set in the Admin Portal at `/admin/payments`)
| Setting (`app_settings` key) | Meaning |
| :--- | :--- |
| `Payment.InstaPayAddress` | InstaPay payment address (IPA) |
| `Payment.InstaPayBeneficiary` | Name shown to the seller for confirmation |
| `Payment.VodafoneCashNumber` | Vodafone Cash wallet number |
| `Payment.ManualReviewSlaTextAr` / `…En` | Review time shown to sellers (seeded "2–12 hours") |

A method is only offered to sellers once its receiving details are filled in.

### 1.3 Smoke Test Checklist
- [ ] Fill in the details, then as a seller submit a proof for `توضيب`; a second proof with the same reference number is refused (`DUPLICATE_PAYMENT_REFERENCE`).
- [ ] Approve it as Admin: the seller's quota becomes 5 immediately and an email arrives.
- [ ] Reject another with a reason: the seller sees the reason on **My Subscription**.

### 1.4 Cost & Risk
- $0. Screenshots are stored in R2 under `payment-proofs/` with unguessable names; they count toward the 9 GB storage cap.

---

## 2. Online Payments — Paymob and/or Kashier (Needed before online checkout goes live)

### 2.1 What & Why
- **Story:** `STORY-026`. `POST /api/subscriptions/checkout` creates the provider checkout; `POST /api/webhooks/payments/{provider}` activates the subscription when the signed callback arrives.
- A provider only appears to sellers when it is configured. With neither configured, sellers see manual transfer only.

### 2.2 Accounts
- **Paymob (Egypt):** merchant account, a card (and optionally wallet) integration, and the HMAC secret from the dashboard.
- **Kashier (optional):** merchant account, API key, secret key, merchant id.

### 2.3 Variables (Cloud Run API — secrets in Secret Manager, the rest via `CLOUDRUN_API_ENV_VARS`)
| Variable | Notes |
| :--- | :--- |
| `PaymentProviders__PaymobEg__SecretKey` | Secret |
| `PaymentProviders__PaymobEg__PublicKey` | |
| `PaymentProviders__PaymobEg__ApiKey` | Secret |
| `PaymentProviders__PaymobEg__HmacSecret` | Secret — used to verify callbacks |
| `PaymentProviders__PaymobEg__IntegrationId` | |
| `PaymentProviders__KashierEg__ApiKey` | Secret |
| `PaymentProviders__KashierEg__SecretKey` | Secret |
| `PaymentProviders__KashierEg__MerchantId` | |
| `PaymentProviders__KashierEg__Mode` | `test` or `live` |
| `PublicWeb__BaseUrl` | Already required since Sprint 6; the checkout return URL is `{PublicWeb__BaseUrl}/subscription/callback` |

Callback URLs to register with the providers:
- Paymob transaction processed callback: `https://<api-host>/api/webhooks/payments/paymob`
- Kashier webhook: `https://<api-host>/api/webhooks/payments/kashier`

### 2.4 Webhook signature verification — built from the providers' docs, sandbox check still required
- **Kashier:** the keys in `data.signatureKeys` are sorted, rendered as `key=url-encoded value` joined by `&`, and signed with HMAC-SHA256 using the **Payment API Key** (`PaymentProviders__KashierEg__ApiKey`, not the Secret Key); the result is compared with the `x-kashier-signature` header. The test vector published in Kashier's webhook guide passes in the test suite. Only a `pay` event with status `SUCCESS` activates a subscription.
- **Paymob:** the 20 documented fields of `obj` are concatenated in Paymob's documented order and signed with HMAC-SHA512 using the HMAC secret; the result is compared with the `hmac` query parameter. The concatenated string matches Paymob's worked example, but Paymob does not publish the secret for that example, so the final hash has **not** been checked against a real Paymob value.
- **Still to confirm in the Paymob sandbox:** that the callback's `obj.order.merchant_order_id` carries the `special_reference` sent at checkout (Paymob's page does not say which field holds it). If it does not, the callback is acknowledged but nothing activates.
- Both checks fail safe: an unverified callback returns `401` and activates nothing.
- **Before going live:** make one sandbox payment per provider and confirm the plan becomes Active.

### 2.5 Smoke Test Checklist
- [ ] Sandbox card payment for `توضيب`: the callback page turns to success and the plan is Active for 30 days.
- [ ] Re-send the same callback: nothing changes.
- [ ] Tamper with the signature: `401`, nothing activated.

### 2.6 Cost & Risk
- Provider transaction fees apply (see each provider's current pricing). No monthly cost assumed.

---

## 3. Push Notifications (Needed for the next Mobile build)

### 3.1 What & Why
- Subscription events (activated, proof rejected, expiring in 3 days, expired) are sent by email and by Expo push.
- The Mobile app now includes `expo-notifications` (native), so **a new EAS build is required**; builds made before this sprint silently skip push.

### 3.2 Setup
| Item | Where |
| :--- | :--- |
| Android: Firebase project + `google-services.json` | EAS file secret named `GOOGLE_SERVICES_JSON` (read by `Mobile/app.config.js`) |
| Android: FCM V1 service account key | Uploaded to EAS credentials for the project |
| iOS: APNs key | Managed by EAS during the iOS build (requires the paid Apple Developer account) |
| API | No new variable; uses the existing Expo push endpoint (`Push:ExpoUrl`) |

### 3.3 Smoke Test Checklist
- [ ] Install the new build on a real device, sign in, allow notifications; a row appears in `device_push_tokens`.
- [ ] Approve a manual proof for that user: a push arrives and tapping it opens **My Subscription**.
- [ ] Sign out: the token row is removed.

### 3.4 Cost & Risk
- $0 (Expo push and FCM are free). Each EAS build counts against the free-tier monthly build quota.

---

## 4. WhatsApp OTP — Meta WhatsApp Business (Optional; off by default)

### 4.1 What & Why
- **Story:** `STORY-006`. When `Auth.RequireWhatsAppOtpOnFirstListing` is on (Admin → Plans → flags), unverified sellers must confirm their phone by a WhatsApp code before posting. Never SMS.
- Meta only delivers business-initiated codes through an approved **Authentication** template, so a template must exist before the flag is turned on.

### 4.2 Setup
1. Meta Business account, a WhatsApp Business Account and a registered sender phone number.
2. Create and get approved an **Authentication** template named `jadded_otp` in Arabic (`ar`) with the copy-code button.
3. Create a long-lived (system user) access token with WhatsApp messaging permission.

| Variable (Cloud Run API) | Notes |
| :--- | :--- |
| `Whatsapp__PhoneNumberId` | Sender phone number id |
| `Whatsapp__AccessToken` | Secret |
| `Whatsapp__OtpTemplateName` | Default `jadded_otp` |
| `Whatsapp__OtpTemplateLanguage` | Default `ar` |

### 4.3 Smoke Test Checklist
- [ ] With the flag off: posting a listing never asks for a code.
- [ ] With the flag on and the variables set: an unverified seller gets a WhatsApp code, verifies, and the listing submit goes through.
- [ ] With the flag on but variables missing: the seller sees "verification unavailable" (`WHATSAPP_OTP_UNAVAILABLE`). **Do not switch the flag on before the template is approved**, or sellers cannot post.

### 4.4 Cost & Risk
- Meta charges per authentication conversation (see Meta's current rate card for Egypt). The flag exists to control this cost.

---

## 5. Background Jobs (Decision needed)

- `production-cd.yml` deploys the API with `Jobs__Enabled=false`.
- Effect in Sprint 7: plan entitlement, quota and feed priority are computed from subscription dates and are correct without jobs. What does **not** happen while jobs are off: marking subscriptions `Expired`, the "expired" notification, and the 3-day reminder (`Jobs__SubscriptionLifecycleCron`, default `15 3 * * *`). Listing auto-expiry (Sprint 4) is affected the same way.
- To enable: set `Jobs__Enabled=true` (and the Hangfire storage it requires) on the Cloud Run API service.

---

## 6. Database Migration (`0011_subscriptions_payments_boosts_and_push_tokens.sql`)

- Adds payment columns to `user_subscriptions`; creates `manual_payment_proofs`, `listing_boosts`, `device_push_tokens`; seeds the Launch Promo, boost price, WhatsApp-OTP flag and manual-payment settings in `app_settings`.
- Applied automatically at API startup. **Not yet executed against a real PostgreSQL** during development; watch the first deployment's startup log.

---

## 7. Sprint Status Table (`Needed now | Needed next Sprint | Optional`)

| Integration / Account | Purpose | Sprint | Status |
| :--- | :--- | :--- | :--- |
| **InstaPay / Vodafone Cash details** | Manual subscription payments | Sprint 7 | **Needed now** *(Admin Portal, no account)* |
| **Paymob** | Online checkout + webhook | Sprint 7 | **Needed before online checkout** *(sandbox payment check first — §2.4)* |
| **Kashier** | Alternative online checkout | Sprint 7 | **Optional** *(same sandbox check)* |
| **New EAS build** | Ship `expo-notifications` | Sprint 7 | **Needed now** *(for push)* |
| **Firebase / FCM V1 (Android)** | Push delivery on Android | Sprint 7 | **Needed now** *(for push)* |
| **Meta WhatsApp Business + template** | WhatsApp OTP (`STORY-006`) | Sprint 7 | **Optional** *(flag off by default)* |
| **`Jobs__Enabled=true`** | Expiry + reminder notifications | Sprint 7 | **Decision needed** |
| **Neon Postgres (`0011_…`)** | Payments, boosts, push tokens | Sprint 7 | **Needed now** *(auto-applied)* |
| **`PublicWeb__BaseUrl`, `SITE_URL`, `EXPO_PUBLIC_WEB_URL`** | Public web address (from Sprint 6) | Sprint 6 | **Still needed** *(also used for the checkout return URL)* |
