# Sprint 8 — External Integrations & Credentials Briefing

- **Sprint:** Sprint 8 — Launch Blockers (`STORY-046`, `047`, `048`, `049`, `050`, `051`, `052`, `053`, `054`, `055`)
- **Prepared by:** `integrations-engineer` (Stage 7)
- **Target Audience:** `@i-radi`
- **Security Rule:** This document contains **zero real secrets**. Store all keys in GitHub Secrets/Variables, Google Cloud Secret Manager, or Expo EAS Environment Variables.
- **Source note:** variable names below were checked against the code and the workflows. Provider dashboards change; confirm each provider step against the provider's current official documentation before relying on it.

---

## Executive Summary

Sprint 8 adds a few values that the production deployment now depends on. In order of urgency:

1. **Before merging to `Production`:** create the Secret Manager secret `JOBS_TRIGGER_SECRET` (and `BOOTSTRAP_ADMIN_PASSWORD` if a bootstrap admin email is set). Without them the API deployment **fails** (section 1).
2. **Before the production deploy:** apply migrations `0011`–`0020` on a **Neon branch**. They have never run on a real PostgreSQL (section 2).
3. **Email and the public web address** must be configured: password reset and listing emails depend on them (sections 4 and 5).
4. **After the first deploy:** confirm the hourly Cloud Scheduler job exists and runs. A missing permission only produces a warning, so a green deployment does not prove it (section 1.4).
5. **Before announcing:** correct the approximate neighbourhood coordinates and review the free-launch limits in the Admin Portal (sections 8 and 9).
6. **Before paying for ads:** create the three tracking IDs and set the dashboard options listed in section 3.
7. **Before the stores:** a **new EAS build** is required, and a production build now fails without two https URLs (section 7).

Nothing in this sprint needs a payment account: launch is free.

---

## 1. Production Secrets and Scheduled Jobs (Needed before the merge)

### 1.1 What & Why
- **Story:** `STORY-054`, `STORY-048`. Cloud Run scales to zero, so in-process scheduling stays off (`Jobs__Enabled=false`). Instead, Cloud Scheduler calls `POST /api/internal/jobs/run` every hour with the header `X-Jobs-Secret`. That run expires listings, sends the 3-day and expired messages, processes subscription expiry and purges old records.
- The bootstrap admin password moved from a GitHub secret to Secret Manager.
- **The first deploy after the merge fails** if `JOBS_TRIGGER_SECRET` does not exist in Secret Manager. The same applies to `BOOTSTRAP_ADMIN_PASSWORD` whenever `BOOTSTRAP_ADMIN_EMAIL` is set.

### 1.2 Names and where each goes
| Name | Where | Required | Notes |
| :--- | :--- | :--- | :--- |
| `JOBS_TRIGGER_SECRET` | Google Secret Manager | Always | At least 32 characters; no spaces, commas or trailing newline (the scheduler step accepts only letters, digits and `._~+/=-`). Reaches the API as `Jobs__TriggerSecret` |
| `BOOTSTRAP_ADMIN_PASSWORD` | Google Secret Manager | Only with `BOOTSTRAP_ADMIN_EMAIL` | Strong password, no trailing newline. Reaches the API as `BootstrapAdmin__Password` |
| `BOOTSTRAP_ADMIN_EMAIL` | GitHub variable or secret | Optional | |
| `BOOTSTRAP_ADMIN_FULLNAME` | GitHub variable or secret | Optional | Defaults to `Jadded Admin` |
| `SITE_URL` | GitHub **variable** (not a secret) | Recommended | https origin without a path, e.g. `https://jadded.eg`. The workflow passes it to Web as `SITE_URL` and to the API as `PublicWeb__BaseUrl` |
| `GCP_SCHEDULER_REGION` | GitHub variable | Optional | Falls back to `GCP_REGION`, then `us-east1`. Set it if Cloud Scheduler is not offered in the Run region |
| `CLOUDRUN_API_SECRETS` | GitHub variable | Optional | If you override it, keep the four default secrets; the workflow appends the two new ones when they are missing |

**Delete the old GitHub secret `BOOTSTRAP_ADMIN_PASSWORD`.** It is no longer read.

### 1.3 How to obtain
Run in Git Bash, Linux, macOS or Cloud Shell. PowerShell pipes add a newline, which breaks the value.

```bash
openssl rand -hex 32 | tr -d '\n' | gcloud secrets create JOBS_TRIGGER_SECRET --data-file=- --project=<PROJECT_ID>
# Type the password, then press Enter. It is not echoed.
read -rs P && printf '%s' "$P" | gcloud secrets create BOOTSTRAP_ADMIN_PASSWORD --data-file=- --project=<PROJECT_ID>; unset P
```

Enable the APIs `secretmanager.googleapis.com` and `cloudscheduler.googleapis.com`, then grant:

| Principal | Role | Scope |
| :--- | :--- | :--- |
| Cloud Run runtime service account of the API | `roles/secretmanager.secretAccessor` | `JOBS_TRIGGER_SECRET`, `BOOTSTRAP_ADMIN_PASSWORD` and the existing API secrets |
| Deploy service account (`GCP_SERVICE_ACCOUNT`) | `roles/secretmanager.secretAccessor` | `JOBS_TRIGGER_SECRET` |
| Deploy service account | `roles/cloudscheduler.admin` | Project |

### 1.4 The scheduler job
The workflow creates or updates `<CLOUDRUN_API_SERVICE or jadded-api>-scheduled-jobs`: schedule `0 * * * *`, time zone `Africa/Cairo`, attempt deadline 300 s.

If the deploy service account lacks the permissions above, the step **only warns** ("Cloud Scheduler job not configured") and the deployment still shows green. Create the job yourself:

```bash
gcloud scheduler jobs create http jadded-api-scheduled-jobs \
  --project=<PROJECT_ID> --location=<REGION> \
  --schedule='0 * * * *' --time-zone=Africa/Cairo \
  --uri=https://<api-host>/api/internal/jobs/run --http-method=POST \
  --attempt-deadline=300s \
  --headers=X-Jobs-Secret=<VALUE_OF_JOBS_TRIGGER_SECRET>
```

The command puts the secret in your shell history; clear it afterwards.

### 1.5 Smoke Test Checklist
- [ ] The API deployment succeeds and the run has no "Cloud Scheduler job not configured" warning.
- [ ] `gcloud scheduler jobs run jadded-api-scheduled-jobs --location=<REGION>` then check the job's last attempt succeeded and the API logs show the run.
- [ ] `POST /api/internal/jobs/run` without the header returns `401` (a `404` means the API received no secret, or one shorter than 32 characters).
- [ ] With the bootstrap email set: sign in and open `/admin`.
- [ ] `/health/jobs` is healthy. It reports only recorded failures, not when jobs last ran, so it does not replace the scheduler check.

### 1.6 Cost & Risk
- Secret Manager and Cloud Scheduler usage here is expected to fall within Google's free tier (confirm against current pricing). An hourly call also wakes Cloud Run and the database once an hour.
- Anyone who can view Cloud Scheduler jobs in the project can read the header value. Keep that role narrow.
- A failed job makes the endpoint return `500`, which Cloud Scheduler records as a failed attempt. No alert is configured; add one if you want to be told.
- Rotating the secret: add a new version, then redeploy (this updates both the API and the job).
- Changing `BOOTSTRAP_ADMIN_PASSWORD` does not change the password of an admin that already exists; change it in the app. Once the admin exists you may remove `BOOTSTRAP_ADMIN_EMAIL`.
- If an earlier deployment passed the password as a plain environment variable, old Cloud Run revisions still show it: change that password and delete those revisions.

---

## 2. Database Migrations `0011`–`0020` (Needed before the production deploy, $0)

### 2.1 What & Why
- The API applies pending migrations automatically at startup, in filename order, each in its own transaction. **None of `0011`–`0020` has been applied to a real PostgreSQL.** A failing migration stops the new API revision from starting.

| File | What it does |
| :--- | :--- |
| `0011_subscriptions_payments_boosts_and_push_tokens.sql` | Payment columns on subscriptions; tables for manual proofs, boosts and device push tokens; payment and OTP settings |
| `0012_user_avatars.sql` | Profile photo columns on users |
| `0013_drop_boilerplate_products_and_items.sql` | **Drops** the sample tables `products` and `items` and one unused setting |
| `0014_free_launch_mode.sql` | Seeds the free-launch settings (paid plans off, limits 5 / 3, 30 days) |
| `0015_listing_lifecycle.sql` | Records why a listing was rejected and when the expiry reminder was sent; backfills existing rejected listings |
| `0016_password_reset.sql` | Allows password-reset codes |
| `0017_borg_el_arab_neighbourhoods.sql` | Adds nine neighbourhoods; renames the old Borg El Arab row to "(general)" and reorders Alexandria districts |
| `0018_user_preferred_language.sql` | Stored language per user, default Arabic |
| `0019_admin_limit_override_and_takedown.sql` | Listing-limit override, unban restore fields, moderation waiting time |
| `0020_signup_attribution.sql` | First-touch campaign fields on users |

### 2.2 How to apply on a Neon branch
1. In Neon, create a branch from the production database (or from an empty one if production does not exist yet).
2. Run the API locally against the branch, so the same migrator that production uses applies the files and records them:

```powershell
$env:ConnectionStrings__Database = "<branch connection string>"
$env:ConnectionStrings__DirectDatabase = "<branch direct connection string>"
dotnet run --project API/src/Jadded.Api
```

Set both: the development settings file points at a local database and would otherwise win. A development run may also create local test data such as a development admin, so never point it at the production database.

3. Stop the API, delete the branch when you are done, and remove the two variables from your shell.

### 2.3 Smoke Test Checklist
- [ ] The log shows `Applied SQL migration` for every pending file from `0011` to `0020`, with no error.
- [ ] `select name from schema_migrations order by name;` lists all of them.
- [ ] A second start applies nothing.
- [ ] Existing listings, districts and waitlist rows are still there.

### 2.4 Cost & Risk
- $0 on a plan that includes branching (confirm your Neon plan). Confirm point-in-time restore is available before the production deploy, because `0013` deletes tables.
- Do not edit a migration after it has been applied: the API only logs a warning and does not run it again.

---

## 3. Tracking and Consent — GA4, Meta Pixel, Clarity (Needed before paid ads)

### 3.1 What & Why
- **Story:** `STORY-053`. Web only; the mobile app has no tracking SDK.
- All three IDs are optional. A tool with no ID never loads; with no ID at all there is no consent banner.

### 3.2 Variables
| Name | Where | Notes |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | GitHub repository **variable** | `G-…` |
| `NEXT_PUBLIC_META_PIXEL_ID` | GitHub repository **variable** | Numeric Pixel ID |
| `NEXT_PUBLIC_CLARITY_PROJECT_ID` | GitHub repository **variable** | Clarity project ID |

They are **build-time** values: after adding or changing one, redeploy the Web app. They are public identifiers, not secrets.

### 3.3 How to obtain, and the dashboard settings that matter
Confirm each step against the provider's current documentation.

- **GA4** (<https://analytics.google.com>): create a property and a Web data stream, copy the Measurement ID. In that stream's Enhanced Measurement page-view settings, **turn OFF "Page changes based on browser history events"**. The app sends its own page views, so leaving it on counts them twice and may report pages the app deliberately skips.
- **Meta Pixel** (<https://business.facebook.com/events_manager>): create a Web data source, copy the Pixel ID. **Keep automatic advanced matching OFF.** Domain verification needs a custom domain.
- **Clarity** (<https://clarity.microsoft.com>): create a project, copy the project ID. Review the **masking** mode and prefer the strictest one: recordings are of real pages, which can show seller names and revealed phone numbers.

### 3.4 Consent banner behaviour
- On the first visit the banner offers **Accept** and **Decline** with equal prominence and links to `/privacy`.
- Nothing is loaded from Google, Meta or Microsoft before Accept.
- The choice is remembered for 180 days; the footer link **Privacy choices** reopens it.
- No tracking script, page view or event on `/admin` or `/account`.
- Withdrawing consent stops further events, removes the tools' cookies on your site and reloads. Data already sent, and cookies on the providers' own domains, are not removed.
- Events that happen before consent are dropped, so dashboard numbers will be lower than real numbers.

| Action | Meta Pixel | GA4 |
| :--- | :--- | :--- |
| Page view | `PageView` | `page_view` |
| Account becomes active | `CompleteRegistration` | `sign_up` |
| First submission of a listing | `SubmitApplication` | `generate_lead` |
| Contact a seller (once per listing per browser session) | `Contact` | `contact` |

### 3.5 Campaign links (UTM)
The Web app stores `utm_source`, `utm_medium`, `utm_campaign` and `utm_content` (not `utm_term`), plus the referrer host and landing path, for 90 days, first touch only, whether or not consent was given. They are saved on the account at sign-up and can be filtered in `/admin/users`.

Ready example, a Facebook ad aimed at Borg El Arab residents (replace `<web-host>`):

```text
https://<web-host>/?utm_source=facebook&utm_medium=paid_social&utm_campaign=borg_el_arab_residents&utm_content=video_ar_01
```

Use lowercase Latin words, keep the same `utm_campaign` for one campaign, change `utm_content` per creative, and never put personal data in a link. The area targeting itself is set in the Meta ad, not in the link. A sign-up made in the mobile app, or in a different browser from the one that opened the ad, carries no attribution.

### 3.6 Smoke Test Checklist
- [ ] In a private window, open the example link: the banner appears and the browser's network tab shows no request to Google, Meta or Clarity.
- [ ] Press Decline and browse: still no request.
- [ ] Reopen **Privacy choices**, Accept: GA4 Realtime shows the visit once per page, and Meta Pixel Helper shows `PageView`.
- [ ] Register a test account from that window: `CompleteRegistration` / `sign_up` arrive once, and `/admin/users` shows `facebook / paid_social / borg_el_arab_residents`.
- [ ] Open `/account` and `/admin`: no tracking requests.

### 3.7 Cost & Risk
- The three tools are free at this scale (confirm current terms). Ad spend is separate; set a spending limit in the Meta ad account.
- The privacy page wording has had no legal review (planned in `STORY-058`).

---

## 4. Listing Notifications and Stored Language (Needed for launch)

### 4.1 What & Why
- **Story:** `STORY-049`. Sellers receive email **and** push when a listing is approved, needs revision, is rejected, suspended by reports, taken down, restored, about to expire in 3 days, or expired.
- Each user has a stored language (Arabic by default, set at sign-up and changeable); messages caused by an admin or a scheduled job use it.

### 4.2 Variables
| Name | Where | Notes |
| :--- | :--- | :--- |
| `PublicWeb__BaseUrl` | Cloud Run API env (set from the `SITE_URL` variable, or directly in `CLOUDRUN_API_ENV_VARS`) | Used for links in emails. **If unset, links point to the default `https://jadded.eg`** |
| `Email__Provider`, `Email__From`, `Email__TeamInbox` | `CLOUDRUN_API_ENV_VARS` | `Email__Provider=resend` recommended |
| `Email__ResendApiKey` | Secret Manager `RESEND_API_KEY`, mapped in `CLOUDRUN_API_SECRETS` | |

No email variable is new, but listing emails now depend on them: with the production default (`smtp` with no host) every send fails and is only logged.

### 4.3 How to obtain
Verify a sending domain and create an API key at <https://resend.com> (see section 4.6 of the [master report](./integrations-master-report-en.md)). Confirm against Resend's current documentation.

Push needs the Firebase / APNs setup from [Sprint 7](./sprint-7-integrations.md) section 3 **and a new EAS build** (section 7 below). Web-only users get email only.

### 4.4 Smoke Test Checklist
- [ ] Approve a listing: the seller receives an email in their language and the link opens the listing on your site.
- [ ] On a device with the new build, the push arrives and tapping it opens **My listings**, both with the app closed and open.
- [ ] Switch a user to English, reject a listing from an Arabic admin session: the message is English.

### 4.5 Cost & Risk
- Resend's free allowance is limited per day and per month (confirm current limits); each listing event is one email.
- Messages are sent immediately and are not retried. A failed expiry reminder is not sent again.

---

## 5. Password Reset and Change (Needed for launch)

### 5.1 What & Why
- **Story:** `STORY-047`. `/forgot-password` emails a code; `/reset-password` sets the new password. It relies entirely on the email provider of section 4.
- Codes expire in **10 minutes**; 60 seconds between sends, at most 5 per hour, 5 attempts per code. New passwords need 8+ characters with an uppercase letter and a digit.

### 5.2 Configuration
No new variable.

### 5.3 Smoke Test Checklist
- [ ] Request a reset: the code arrives within a minute and works once.
- [ ] A code older than 10 minutes is refused.
- [ ] After the reset the old password fails, other devices are signed out once their current session token expires, and a "password was changed" email arrives.
- [ ] Request a reset for an unknown address: the screen answers the same way and no email is sent.

### 5.4 Cost & Risk
- $0 beyond email volume. Someone who knows an email address can use up that account's 5 codes per hour (follow-up for `STORY-056`).
- The Web app calls the API from its own server, so if the sign-in rate limit is counted per IP, all web visitors may share it (30 per minute by default). Watch for `429` errors at launch; the fix is planned in `STORY-056`.

---

## 6. Listing Limits and Free Launch Settings (Review before launch, $0)

### 6.1 What & Why
- **Story:** `STORY-055`. Launch is free: pricing, subscription and boost screens are hidden and limits come from the account type.

### 6.2 Where to change them
Admin Portal → `/admin/plans` → **Free launch mode** (`وضع الإطلاق المجاني`).

| Setting (`app_settings` key) | Default | Range |
| :--- | :--- | :--- |
| `Subscriptions.PaidPlansEnabled` | off | keep off for launch |
| `Listings.FreeLimitIndividual` | 5 | 1–100 |
| `Listings.FreeLimitMerchant` | 3 | 1–100 |
| `Listings.FreeDurationDays` | 30 | 1–365 |
| `Discovery.IndividualsOnlyDefault` | off | on / off |

For one seller only, use the listing-limit override in `/admin/users` (1–50, end date within 365 days, reason required).

### 6.3 Smoke Test Checklist
- [ ] `/pricing` and `/subscription` are not reachable from the menus.
- [ ] An individual is refused a 6th active listing and a merchant a 4th.
- [ ] A merchant listing shows the merchant badge.

### 6.4 Cost & Risk
- $0. Lowering a limit does not remove existing listings; it only blocks new ones.

---

## 7. Mobile Build (Needed before the stores)

### 7.1 What & Why
- **Story:** `STORY-051`, `049`, `054`. New native modules `expo-image` and `expo-image-manipulator` (photo compression) mean **a new store build**; an older binary cannot run this code.
- A `production` EAS build now **fails** unless the two URLs below are present, https and not local.

### 7.2 Variables (expo.dev → project → Environment variables, environment `production`)
| Name | Required | Notes |
| :--- | :--- | :--- |
| `EXPO_PUBLIC_API_URL` | Yes | https API URL, no `/api` suffix |
| `EXPO_PUBLIC_WEB_URL` | Yes | https Web origin |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` | For Google sign-in | |
| `GOOGLE_SERVICES_JSON` | For Android push | File variable |

`EXPO_TOKEN` stays a GitHub secret. Set the same names in the `preview` environment for preview builds (they are not checked).

### 7.3 How to obtain
The URLs are your deployed API and Web addresses. The Google and Firebase values are covered in sections 4.7 and 5.3 of the [master report](./integrations-master-report-en.md).

### 7.4 Smoke Test Checklist
- [ ] Run `deploy-mobile-eas.yml` with profile `production`: the build is not blocked.
- [ ] On a real device, add camera photos (including a rotated one, and HEIC on iPhone): upload succeeds and orientation is correct.
- [ ] Listing images load, and push works.

### 7.5 Cost & Risk
- Each build counts against the EAS monthly free quota. A `mobile-v*` tag builds both platforms with the production profile.

---

## 8. Neighbourhood Coordinates (Correct before launch, $0)

### 8.1 What & Why
- **Story:** `STORY-046`. The nine Borg El Arab neighbourhoods were seeded with **approximate** coordinates, which drive distance ordering.

### 8.2 Where
Admin Portal → `/admin/geo`. Copy each neighbourhood's latitude and longitude from a map you trust (accepted range: latitude 22.0–31.7, longitude 24.7–36.9). No maps account or key is needed.

### 8.3 Smoke Test Checklist
- [ ] Every neighbourhood has been checked on a map.
- [ ] Selecting a neighbourhood shows nearby listings first.

### 8.4 Cost & Risk
- $0. Wrong coordinates do not break anything but order listings badly.

---

## 9. Not Yet Verified

Nothing below has been run for real. Treat the smoke tests above as the first execution.

- **Real device:** photo compression (rotation, HEIC, low-end Android), push delivery and tap routing, Android channel name and sound.
- **Real browser:** 360 px layouts in Arabic and English, the consent banner with the sticky contact bar.
- **Real PostgreSQL:** migrations `0011`–`0020`.
- **Real GCP:** the updated `production-cd.yml`, the Secret Manager references, IAM roles and the Cloud Scheduler job.
- **Real tracking accounts:** no event has reached GA4, Meta or Clarity.
- **Real email provider:** password-reset and listing emails.

---

## 10. Sprint Status Table (`Needed now | Needed next Sprint | Optional`)

| Integration / Account | Purpose | Sprint | Status |
| :--- | :--- | :--- | :--- |
| **`JOBS_TRIGGER_SECRET`** | Protects the jobs endpoint | Sprint 8 | **Needed now** *(before the merge)* |
| **`BOOTSTRAP_ADMIN_PASSWORD` (Secret Manager)** | First admin | Sprint 8 | **Needed now** *(if the bootstrap email is set)* |
| **Cloud Scheduler + IAM roles** | Hourly jobs | Sprint 8 | **Needed now** |
| **Neon branch (`0011`–`0020`)** | Migration rehearsal | Sprint 8 | **Needed now** *(before the deploy)* |
| **`SITE_URL` / `PublicWeb__BaseUrl`** | Public web address | Sprint 8 | **Needed now** |
| **Email provider (Resend)** | Registration, password reset, listing emails | Sprint 8 | **Needed now** |
| **New EAS build + FCM** | New native modules, push | Sprint 8 | **Needed now** *(for mobile)* |
| **GA4 / Meta Pixel / Clarity** | Campaign measurement | Sprint 8 | **Needed before paid ads** *(optional otherwise)* |
| **`GCP_SCHEDULER_REGION`** | Scheduler region override | Sprint 8 | **Optional** |
| **Paymob / Kashier / WhatsApp** | Payments, OTP | Sprint 7 | **Optional** *(deferred; launch is free)* |
