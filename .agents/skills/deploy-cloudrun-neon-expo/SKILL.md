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
  - All deploy jobs (`production-cd.yml` `deploy-api` & `deploy-web`, and `deploy-mobile-eas.yml`) target the GitHub `production` Environment requiring manual approval from `@i-radi`.
- **QA & Staging (`ci.yml`):** Runs **3 jobs** (`API (.NET 10 Build & Test)`, `Web (Typecheck, Lint, Test, Build)`, `Mobile (Typecheck & Jest)`) on pushes to `QA`/`Staging` and on all PRs targeting `QA`/`Staging`/`Production` — no deployments.
- **Production (`production-cd.yml`):** Runs **5 stages** on `Production` pushes: 3 parallel test jobs → `deploy-api` (Cloud Run, after manual `production` approval) → `deploy-web` (Cloud Run, automatically wired to `API_BASE_URL` from `deploy-api` output unless overridden, after manual `production` approval).
- **Mobile EAS (`deploy-mobile-eas.yml`):** Triggered **only** on `workflow_dispatch` or `mobile-v*` tags to protect the ~15 Android + 15 iOS/month free-tier build quota.

## Required GitHub Secrets / Variables
- **Google Cloud Run (API & Web):** `GCP_PROJECT_ID`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `GCP_REGION` (default `us-east1`), optional `CLOUDRUN_API_SERVICE` / `CLOUDRUN_WEB_SERVICE`.
- **API Runtime Secrets (Cloud Secret Manager):** `CLOUDRUN_API_SECRETS` (defaults to `DATABASE_URL=DATABASE_URL:latest,DIRECT_DATABASE_URL=DIRECT_DATABASE_URL:latest,Auth__SigningKey=AUTH_SIGNING_KEY:latest,Secrets__EncryptionKey=SECRETS_ENCRYPTION_KEY:latest`). Requires a billed GCP project for Secret Manager and custom Dockerfile builds.
- **Web Runtime Variables:** `API_BASE_URL` (optional override; defaults automatically to `${{ needs.deploy-api.outputs.api_url }}/api`), `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_DEMO_MODE`.
- **Mobile EAS:** `EXPO_TOKEN` (only used on `workflow_dispatch` or `mobile-v*` tags).
