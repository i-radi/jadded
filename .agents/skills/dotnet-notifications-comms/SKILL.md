---
name: dotnet-notifications-comms
description: Use Dual Email (SMTP + Resend + Dev Log), Meta WhatsApp OTP, and Expo Push Notifications in Jadded API/. Jadded never uses SMS OTP.
---

# Notifications & Communications (`API/`)

## 1. Dual Email (`IEmailSender` & `ITeamNotifier`)
Switch seamlessly via `Email:Provider`:
- `smtp`: Standard SMTP (`Email:Smtp:Host`, `Port`, `Username`, `Password`, `EnableSsl`) — works with Gmail, Microsoft 365, Zoho, or custom relays.
- `resend`: Resend HTTP API via `IResendRefitApi` (`Email:ResendApiKey` or env `RESEND_API_KEY`).
- `log`: Dev-only console logger (`LoggingEmailSender` — automatically blocked in `Production` via `StartupOptionsValidation`).
- `noop`: Silent no-op.
- `EmailTemplates` provides bilingual EN/AR verification, reset, and OTP bodies.
- `ITeamNotifier` (`EmailTeamNotifier`) sends operational alerts to `Email:TeamInbox` over whichever provider is active.

## 2. OTP policy (no SMS)
- **Email OTP** is always on for email/password registration (no feature flag) and is sent through `IEmailSender`.
- **Phone/business OTP** is sent via Meta WhatsApp (`IWhatsappGateway`) only, behind a DB feature flag (`Auth.RequireWhatsAppOtpOnFirstListing`).
- The legacy `ISmsVerifier` / Twilio adapter is deprecated and is removed when STORY-034 / STORY-006 are implemented. Do not add new SMS flows.

## 3. Expo Push (`IPushSender`) & Meta WhatsApp (`IWhatsappGateway`)
- `ExpoPushSender` chunks batches of 100 and returns `DeviceNotRegistered` tokens to prune stale device rows.
- `MetaWhatsappGateway` sends messages via Meta Graph API (`IMetaWhatsappRefitApi`).
