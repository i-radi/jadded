---
name: deploy-cloudrun-neon-expo
description: Configure and troubleshoot RadiBoilerplate deployments to Google Cloud Run (API & Web), Neon Postgres, and Expo EAS (Mobile).
---

# Cloud Run, Neon Postgres & Expo EAS Deployment

## Branch & CI/CD Policy
- **Branches:** `Production` (default), `Staging`, `QA`, `main` (NO `dev` branch).
- **PR-only:** Direct commits to `QA`, `Staging`, and `Production` are prohibited.
- **Manual-Only Production Approval:**
  - AI agents MUST NEVER run `gh pr merge` or `gh pr review --approve` on `Production` PRs. Always open the PR and let `@i-radi` manually approve and merge in the GitHub UI.
  - All deploy jobs (`deploy-api.yml`, `deploy-frontend.yml`, `deploy-mobile-eas.yml`) target the GitHub `production` Environment requiring manual approval from `@i-radi`.
- **Deployments:** Triggered **only** on `Production` (and manual `workflow_dispatch` / `mobile-v*` tags for Expo EAS to protect the ~15 Android + 15 iOS/month free-tier build quota).

## Required GitHub Secrets / Variables
- **Google Cloud Run (API & Web):** `GCP_PROJECT_ID`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `GCP_REGION` (default `us-east1`).
- **API Runtime Secrets:** `DATABASE_URL` (Neon pooled), `DIRECT_DATABASE_URL` (Neon direct for migrations), `AUTH_SIGNING_KEY` (>= 32 bytes), `SECRETS_ENCRYPTION_KEY` (32 bytes base64).
- **Web Runtime Variables:** `API_BASE_URL` (Cloud Run API URL + `/api`), `NEXT_PUBLIC_DEMO_MODE`.
- **Mobile EAS:** `EXPO_TOKEN` (only used on `workflow_dispatch` or `mobile-v*` tags).
