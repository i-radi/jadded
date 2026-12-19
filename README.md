# **جَدِّد — Jadded** (`i-radi/jadded`)

**Jadded (جَدِّد)** — *«جدّد بيتك.. من بيت لبيت»* — is an Egyptian peer-to-peer and verified-merchant marketplace for home appliances and household goods, built on a **.NET 10 Clean Architecture API**, **PostgreSQL / Neon Postgres**, **Next.js 16 (App Router) Web & Admin Portal**, **Expo v54 React Native Mobile App**, and a **6-Stage Multi-Agent Delivery Pipeline**.


## Monorepo Structure

```text
jadded/
├── API/            # .NET 10 Web API (Jadded.slnx — 7 projects)
├── db/             # PostgreSQL / Neon Postgres baseline, seed, and migrations
├── Web/            # Next.js 16 + React 19 + Tailwind v4 + shadcn/ui + DataTable + BFF + /admin
├── Mobile/         # Expo v54 React Native + Expo Router + EN/AR RTL + EAS (buyer/seller)
├── Business/       # Jadded BRD-002, Epics/Stories, Acceptance Criteria & Jira CSV
├── docs/           # Architecture Playbook (docs/playbook/) & OpenAPI spec (docs/swagger/jadded-api-v1.json)
├── .agents/        # 7 specialized agent roles & 20 skills (including story-delivery-workflow)
└── .github/        # CI/CD workflows (Cloud Run API & Web, Neon Postgres, Expo EAS)
```

## Quick Start

### 1. Database + API (`API/`)
```bash
docker compose up -d postgres
dotnet build API/Jadded.slnx
dotnet test API/Jadded.slnx --no-build
dotnet run --project API/src/Jadded.Api
```
- **Dev Admin Account** (seeded automatically by `BootstrapAdminHostedService` from `appsettings.Development.json`):
  - **Email:** `admin@jadded.eg`
  - **Password:** `Admin@123456`
- **Production:** Set `BootstrapAdmin__Email` and `BootstrapAdmin__Password` via Cloud Run environment secrets.

### 2. Web & Admin Portal (`Web/`)
```bash
cd Web
cp .env.example .env.local
pnpm install
pnpm dev
```

### 3. Mobile (`Mobile/`)
```bash
cd Mobile
cp .env.example .env
npm install
npm run typecheck && npm test
```

## Product & Delivery Docs
- **Approved BRD (`BRD-002`):** [`Business/docs/02-jadded-marketplace-brd.md`](Business/docs/02-jadded-marketplace-brd.md)
- **Epics, 30 Stories & 6-Sprint Roadmap:** [`Business/docs/02-jadded-epics-and-stories.md`](Business/docs/02-jadded-epics-and-stories.md)
- **Multi-Agent Story Delivery Workflow:** [`.agents/skills/story-delivery-workflow/SKILL.md`](.agents/skills/story-delivery-workflow/SKILL.md)

## Branching & Deployment Strategy
- **Branches:** `Production` (default), `Staging`, `QA`, `main` (NO `dev` branch; PRs only).
- **QA & Staging (`ci.yml`):** Every push to `QA` or `Staging` (and every PR to `QA`, `Staging`, or `Production`) runs **3 test jobs** (Backend API, Frontend Web, Mobile) with **no deployments**.
- **Production (`production-cd.yml`):** Every push to `Production` runs **5 stages**:
  1–3. **Test Backend (API), Test Frontend (Web), Test Mobile** (in parallel)
  4. **Deploy Backend (API)** → Google Cloud Run (.NET 10 + Neon Postgres)
  5. **Deploy Frontend (Web)** → Google Cloud Run (Next.js standalone, after Backend succeeds)
- **Mobile (`deploy-mobile-eas.yml`):** Expo EAS builds run only via manual `workflow_dispatch` or `mobile-v*` tags.
