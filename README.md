# `RadiBoilerplate` (`i-radi/radi-boilerplate`)

A production-ready, full-stack enterprise monorepo boilerplate featuring a **.NET 10 Clean Architecture API**, **PostgreSQL / Neon Postgres**, **Next.js 16 (App Router) Web App**, **Expo v54 React Native Mobile App**, and a **Business / Jira Workspace** — powered by curated AI agent roles and skills.

## Monorepo Structure

```text
radi-boilerplate/
├── API/            # .NET 10 Web API (RadiBoilerplate.slnx — 7 projects)
├── db/             # PostgreSQL / Neon Postgres baseline, seed, and migrations
├── docker/         # Local Postgres init script
├── Web/            # Next.js 16 + React 19 + Tailwind v4 + shadcn/ui + DataTable + BFF
├── Mobile/         # Expo v54 React Native + Expo Router + EN/AR RTL + EAS
├── Business/       # BRDs, Epics, Stories, Acceptance Criteria, Jira CSV templates
├── docs/           # Playbook (docs/playbook/) & OpenAPI spec (docs/swagger/)
├── .agents/        # 7 specialized agent roles & 19 skills
└── .github/        # Production-only CI/CD workflows (Cloud Run, Neon, Expo EAS)
```

## Quick Start

### 1. Database + API (`API/`)
```bash
docker compose up -d db
dotnet build API/RadiBoilerplate.slnx
dotnet test API/RadiBoilerplate.slnx --no-build
dotnet run --project API/src/RadiBoilerplate.Api
```

### 2. Web (`Web/`)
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

## Branching & Deployment Strategy
- **Branches:** `Production` (default), `Staging`, `QA`, `main` (NO `dev` branch; direct commits to `QA`/`Staging`/`Production` are blocked — PRs only).
- **QA & Staging (`ci.yml`):** Every push to `QA` or `Staging` (and every PR to `QA`, `Staging`, or `Production`) runs **3 test jobs** (Backend API, Frontend Web, Mobile) with **no deployments**.
- **Production (`production-cd.yml`):** Every push to `Production` runs **5 stages**:
  1–3. **Test Backend (API), Test Frontend (Web), Test Mobile** (in parallel)
  4. **Deploy Backend (API)** → Google Cloud Run (.NET 10 + Neon Postgres)
  5. **Deploy Frontend (Web)** → Google Cloud Run (Next.js standalone, after Backend succeeds)
- **Mobile (`deploy-mobile-eas.yml`):** Expo EAS builds run only via manual `workflow_dispatch` or `mobile-v*` tags.
