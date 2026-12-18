# Sprint 3 — External Integrations & Credentials Briefing

- **Sprint:** Sprint 3 (`STORY-008`, `STORY-009`, `STORY-010`, `STORY-011`, `STORY-012`)
- **Prepared by:** `integrations-engineer` (Stage 7)
- **Target Audience:** `@i-radi`
- **Security Rule:** This document contains **zero real secrets**. Store all keys in GitHub Secrets/Variables, Google Cloud Secret Manager, or Expo EAS Environment Variables.

---

## Executive Summary

**Zero new paid external API keys or third-party vendor accounts are required for Sprint 3.**

All Sprint 3 features—27 Egyptian governorates, 33 Alexandria neighborhoods with coordinates, Haversine proximity distance, `geo_waitlist`, and the 6-parent / 37-subcategory home-goods catalog with pricing rules—run entirely inside **PostgreSQL (Neon Postgres)** + the **.NET 10 API**.

The only infrastructure requirement for Sprint 3 is ensuring the existing **Neon Postgres** migration pipeline applies `0005_egypt_geo_catalog_and_waitlist.sql` and `0006_home_goods_categories.sql` cleanly at API startup.

---

## 1. PostgreSQL / Neon Postgres Migrations (`0005` & `0006`)

### 1.1 What & Why
- **Stories:** `STORY-008`, `STORY-009`, `STORY-010` (`db/migrations/0005_egypt_geo_catalog_and_waitlist.sql`) and `STORY-011`, `STORY-012` (`db/migrations/0006_home_goods_categories.sql`).
- **Purpose:** Creates and seeds the Egypt geo catalog (27 governorates, 33 Alexandria neighborhoods, coordinates), `geo_waitlist` table, and the 6-parent / 37-subcategory home-goods tree with pricing & condition-card rules.
- **Environments:** Development (local Postgres), Staging, Production (Neon Postgres on Cloud Run).

### 1.2 Accounts to Create
- **Already provisioned (Sprint 1):** [Neon Console](https://console.neon.tech/)
- **Pricing:** Free Tier ($0/month; `0.25 CU`, ~112 direct connections, built-in PgBouncer pooler).
- **Lead Time:** Immediate (already active).

### 1.3 Audit of Migration & Connection Wiring
Official docs: [Neon Connection Pooling](https://neon.com/docs/connect/connection-pooling) · [Neon Dual Connection Strings for Migrations](https://neon.com/docs/guides/prisma#connect-to-neon-from-prisma)

An audit of `.github/workflows/production-cd.yml`, `API/src/Jadded.Api/appsettings.Production.json`, `API/src/Jadded.Persistence/DatabaseConnection.cs`, and `API/src/Jadded.Persistence/DatabaseMigrator.cs` confirms:
1. **Migrations enabled in Production:** `.github/workflows/production-cd.yml` (line 165) sets `Migrations__Enabled=true` in `API_ENV_VARS`, matching `appsettings.Production.json`.
2. **Direct (unpooled) connection used for migrations:** `.github/workflows/production-cd.yml` (line 158) mounts both `DATABASE_URL=DATABASE_URL:latest` (pooled, `-pooler` hostname for runtime traffic) and `DIRECT_DATABASE_URL=DIRECT_DATABASE_URL:latest` (direct, no `-pooler` for DDL & advisory locks). `DatabaseMigrator` calls `DatabaseConnection.DirectFrom(configuration)`, which prioritizes `DIRECT_DATABASE_URL` so PostgreSQL advisory locks (`_lockKey = 7_236_001`) and `0005`/`0006` DDL statements do not hit PgBouncer transaction-pooling limitations.

### 1.4 Where Each Key Goes

| Variable Name | Value | Destination | Consumed By |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | Neon **pooled** URI (`...-pooler....neon.tech/...`) | **Cloud Run Secret Manager** (`DATABASE_URL:latest`) | `DatabaseConnection.From()` (API runtime queries) |
| `DIRECT_DATABASE_URL` | Neon **direct** URI (no `-pooler`) | **Cloud Run Secret Manager** (`DIRECT_DATABASE_URL:latest`) | `DatabaseConnection.DirectFrom()` (`DatabaseMigrator` startup) |
| `Migrations__Enabled` | `true` | **Cloud Run Env** (`.github/workflows/production-cd.yml`) | `DatabaseMigrator.StartAsync()` |

### 1.5 Smoke Test Checklist
- [ ] **Local Dev:** Start API (`dotnet run --project API/src/Jadded.Api`) and confirm `0005_egypt_geo_catalog_and_waitlist.sql` and `0006_home_goods_categories.sql` are recorded in the migrations table with 0 errors.
- [ ] **API Endpoints:** `GET /api/geo/governorates` returns 27 governorates (Alexandria active); `GET /api/categories` returns 6 parent categories and 37 subcategories.
- [ ] **Production Deploy:** After merging to `Production` and approving the `production` environment gate, check Cloud Run `jadded-api` logs to verify `0005` and `0006` applied cleanly on first boot.

### 1.6 Cost & Risk
- **Cost:** $0/month on Neon Free Tier.
- **Risk:** If `DIRECT_DATABASE_URL` is accidentally set to the `-pooler` URL, `DatabaseMigrator` advisory locks can fail under PgBouncer transaction mode. Keep `DIRECT_DATABASE_URL` pointed at the unpooled Neon endpoint.

---

## 2. Next Sprint Preview (Sprint 4+ Preparation — Optional Ahead of Time)

Sprint 3 requires **no new external accounts**, but `@i-radi` can prepare the following account ahead of **Sprint 4 (`STORY-013`)**:

### 2.1 Cloudflare R2 (Needed in Sprint 4 — Multi-Photo Listing Uploads)
- **Stories:** `STORY-013` (R2 multi-photo upload & media pipeline).
- **Console:** [Cloudflare Dashboard → R2](https://dash.cloudflare.com/)
- **Pricing & Free Tier:** **$0 egress** (unlimited bandwidth). Free tier includes **10 GB/month** storage, **1M Class A** (writes/lists), and **10M Class B** (reads) per month; beyond free tier, storage is ~$0.015/GB/month.
- **Docs:** [Cloudflare R2 S3 API & Tokens](https://developers.cloudflare.com/r2/api/s3/tokens/) · [Cloudflare R2 Pricing](https://developers.cloudflare.com/r2/pricing/)
- **API Config Keys (`appsettings.Production.json` already sets `FileStorage:Provider = "r2"`):**
  - `FileStorage__Provider=r2`
  - `FileStorage__PublicBaseUrl` (R2 custom domain or `r2.dev` public URL)
  - `FileStorage__R2__AccountId`
  - `FileStorage__R2__Bucket`
  - `FileStorage__R2__AccessKeyId`
  - `FileStorage__R2__SecretAccessKey`

### 2.2 Future `geo_waitlist` Launch Notifications (Sprint 2 Email / Sprint 7 WhatsApp)
- `STORY-010` stores buyer/seller waitlist requests in `geo_waitlist`. Sending future expansion notifications (e.g., Greater Cairo launch) will reuse **Resend** (configured in Sprint 2) and optionally **Meta WhatsApp Business API** (scheduled for Sprint 7 / `STORY-006`).

---

## 3. Sprint Status Table (`Needed now | Needed next Sprint | Optional`)

| Integration / Account | Purpose | Sprint | Status |
| :--- | :--- | :--- | :--- |
| **Neon Postgres (`DATABASE_URL` + `DIRECT_DATABASE_URL`)** | Apply `0005` & `0006` migrations + geo/category queries | Sprint 3 | **Needed now** *(already provisioned)* |
| **New External Paid APIs** | Geo catalog, Haversine distance, categories, waitlist | Sprint 3 | **None required ($0)** |
| **Cloudflare R2 (`FileStorage__R2__*`)** | Multi-photo listing upload (`STORY-013`) | Sprint 4 | **Needed next Sprint** |
| **OpenRouter AI (`Ai__OpenRouterApiKey`)** | Hybrid moderation evaluator (`STORY-017`) | Sprint 5 | **Needed later (Sprint 5)** |
| **Paymob / Kashier** | Subscriptions & 7-day Boosts (`STORY-027`) | Sprint 7 | **Needed later (Sprint 7)** |
| **Meta WhatsApp Business API** | WhatsApp OTP (`STORY-006`) & waitlist alerts | Sprint 7 | **Needed later (Sprint 7)** |
| **Google Maps / Places API** | Not needed (Haversine + seeded neighborhoods used) | — | **Optional / Not needed** |
