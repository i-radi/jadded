---
name: deploy-cloudrun-neon-expo
description: Configure and troubleshoot RadiBoilerplate deployments to Google Cloud Run (API & Web), Neon Postgres, and Expo EAS (Mobile).
---

# Cloud Run, Neon Postgres & Expo EAS Deployment

## Branch & CI/CD Policy
- **Branches:** `Production` (default), `Staging`, `QA`, `main` (NO `dev` branch).
- **PR-only:** Direct commits to `QA`, `Staging`, and `Production` are prohibited.
- **QA & Staging (`ci.yml`):** Runs **3 jobs** (`test-api`, `test-web`, `test-mobile`) on pushes to `QA`/`Staging` and on all PRs targeting `QA`/`Staging`/`Production` — no deployments.
- **Production (`production-cd.yml`):** Runs **5 jobs** on `Production` pushes: `test-api`, `test-web`, `test-mobile` (parallel) → `deploy-api` (Cloud Run) → `deploy-web` (Cloud Run, automatically wired to `API_BASE_URL` from `deploy-api` output unless overridden).
- **Mobile EAS (`deploy-mobile-eas.yml`):** Triggered **only** on `workflow_dispatch` or `mobile-v*` tags to protect the ~20/month free-tier build quota.

## Required GitHub Secrets / Variables
- **Google Cloud Run (API & Web):** `GCP_PROJECT_ID`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `GCP_REGION` (default `us-east1`), optional `CLOUDRUN_API_SERVICE` / `CLOUDRUN_WEB_SERVICE`.
- **API Runtime Secrets (Cloud Secret Manager):** `CLOUDRUN_API_SECRETS` (defaults to `DATABASE_URL=DATABASE_URL:latest,DIRECT_DATABASE_URL=DIRECT_DATABASE_URL:latest,Auth__SigningKey=AUTH_SIGNING_KEY:latest,Secrets__EncryptionKey=SECRETS_ENCRYPTION_KEY:latest`). Requires a billed GCP project for Secret Manager and custom Dockerfile builds.
- **Web Runtime Variables:** `API_BASE_URL` (optional override; defaults automatically to `${{ needs.deploy-api.outputs.api_url }}/api`), `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_DEMO_MODE`.
- **Mobile EAS:** `EXPO_TOKEN` (only used on `workflow_dispatch` or `mobile-v*` tags).
