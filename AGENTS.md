# RadiBoilerplate Monorepo Rules (`AGENTS.md`)

This repository is **RadiBoilerplate** (`i-radi/radi-boilerplate`), a reusable full-stack enterprise monorepo boilerplate.

## Workspace Layout
- `API/` — .NET 10 Clean Architecture / Vertical Slice Web API (`RadiBoilerplate.slnx`)
- `db/` — PostgreSQL / Neon Postgres baseline & SQL migrations
- `Web/` — Next.js 16 (App Router) + React 19 + Tailwind CSS v4 + shadcn/ui + RTL + DataTable
- `Mobile/` — Expo v54 React Native + Expo Router + EN/AR RTL
- `Business/` — BRDs, Epics, Stories, Acceptance Criteria, and Jira CSV templates
- `.agents/` — 7 agent roles (`.agents/agents/`) and 19 skills (`.agents/skills/`)
- `docs/` — Playbook (`docs/playbook/`) and OpenAPI spec (`docs/swagger/radiboilerplate-api-v1.json`)

## Git & Deployment Policy
- **Branches:** `Production` (default), `Staging`, `QA`, `main`. **There is NO `dev` branch.**
- **PR-only:** Direct commits to `QA`, `Staging`, and `Production` are prohibited. Always work on a feature branch and merge via Pull Request.
- **QA & Staging CI (`ci.yml`):** Pushes to `QA` or `Staging` (and all PRs targeting `QA`, `Staging`, or `Production`) run **3 test jobs** (Backend API, Frontend Web, Mobile) with **zero deployments**.
- **Production CI/CD (`production-cd.yml`):** Pushes to `Production` run **5 stages** — 3 parallel test jobs (API, Web, Mobile) → **Deploy Backend (API)** to Cloud Run → **Deploy Frontend (Web)** to Cloud Run.
- **Mobile EAS Builds (`deploy-mobile-eas.yml`):** Triggered **only** via `workflow_dispatch` or `mobile-v*` tags to protect the Expo free-tier build quota (~20 builds/month).

## Quality Gates (Run Before Every PR)
- **API:** `dotnet build API/RadiBoilerplate.slnx` (0 warnings, 0 errors), then `dotnet test API/RadiBoilerplate.slnx --no-build` (sequentially, never in parallel).
- **Web:** `cd Web && pnpm typecheck && pnpm lint && pnpm test && pnpm build`
- **Mobile:** `cd Mobile && npm run typecheck && npm test`
