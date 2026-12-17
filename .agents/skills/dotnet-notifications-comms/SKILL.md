---
name: dotnet-notifications-comms
description: Use Dual Email (SMTP + Resend + Dev Log), Twilio Verify SMS, Expo Push Notifications, and Meta WhatsApp in RadiBoilerplate API/.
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

## 2. SMS OTP (`ISmsVerifier`)
- Controlled by `SmsOptions` (`TwilioAccountSid`, `TwilioAuthToken`, `TwilioVerifyServiceSid`) plus live database flag `app_settings["sms_twilio_enabled"]` via `IAppSettingsStore`.
- In dev/QA with `TestTools:Enabled = true`, `StaticSmsVerifier` (`Sms:StaticCode`, default `123456`) is accepted.

## 3. Expo Push (`IPushSender`) & Meta WhatsApp (`IWhatsappGateway`)
- `ExpoPushSender` chunks batches of 100 and returns `DeviceNotRegistered` tokens to prune stale device rows.
- `MetaWhatsappGateway` sends messages via Meta Graph API (`IMetaWhatsappRefitApi`).
