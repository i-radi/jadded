# Jadded Monorepo Rules (`AGENTS.md`)

This repository is **Jadded (`جَدِّد`)** (`i-radi/jadded`), an Egyptian peer-to-peer and verified-merchant home goods marketplace monorepo.

## Workspace Layout
- `API/` — .NET 10 Clean Architecture / Vertical Slice Web API (`Jadded.slnx`)
- `db/` — PostgreSQL / Neon Postgres baseline & SQL migrations
- `Web/` — Next.js 16 (App Router) + React 19 + Tailwind CSS v4 + shadcn/ui + RTL + DataTable
- `Mobile/` — Expo v54 React Native + Expo Router + EN/AR RTL
- `Business/` — BRDs, Epics, Stories, Acceptance Criteria, and Jira CSV templates
- `.agents/` — 7 agent roles (`.agents/agents/`) and 20 skills (`.agents/skills/`)
- `docs/` — Playbook (`docs/playbook/`) and OpenAPI spec (`docs/swagger/jadded-api-v1.json`)

## Git & Deployment Policy
- **Branches:** `Production` (default), `Staging`, `QA`, `main`. **There is NO `dev` branch.**
- **PR-only:** Direct commits to `QA`, `Staging`, and `Production` are prohibited. Always work on a feature branch and merge via Pull Request.
- **CRITICAL — Manual-Only Production Approval:**
  - AI agents **MUST NEVER** run `gh pr merge`, `gh pr review --approve`, `git push origin Production`, or enable auto-merge on any PR targeting `Production` (with or without `--admin`).
  - When work is ready for `Production`, the agent's workflow **MUST STOP** at `gh pr create --base Production` and hand the PR URL to `@i-radi` for manual human review, approval, and merge in the GitHub UI.
  - All Cloud Run (`API`, `Web`) and Expo EAS deployments are additionally gated by the GitHub `production` Environment requiring manual approval from `@i-radi`.
- **QA & Staging CI (`ci.yml`):** Pushes to `QA` or `Staging` (and all PRs targeting `QA`, `Staging`, or `Production`) run **3 test jobs** (Backend API, Frontend Web, Mobile) with **zero deployments**.
- **Production CI/CD (`production-cd.yml`):** Pushes to `Production` run **5 stages** — 3 parallel test jobs (API, Web, Mobile) → **Deploy Backend (API)** to Cloud Run → **Deploy Frontend (Web)** to Cloud Run (both deploy jobs require manual approval in the GitHub `production` environment).
- **Mobile EAS Builds (`deploy-mobile-eas.yml`):** Triggered **only** via `workflow_dispatch` or `mobile-v*` tags to protect the Expo free-tier build quota (~15 Android + 15 iOS builds/month).

## Multi-Agent Story Delivery Workflow (`.agents/skills/story-delivery-workflow/SKILL.md`)
Every Story MUST follow this 6-stage pipeline (plus the per-Sprint Stage 7):
1. **`product-owner` (Business Gap Gate):** Checks Story vs `Business/docs/`. Lists numbered gaps + recommendations and waits for `@i-radi` confirmation; if no gaps, proceeds immediately.
2. **`technical-lead` (Contract Freeze, Read-Only):** Publishes API/Domain contract spec before parallel coding.
3. **Parallel Implementation (`backend-engineer` || `frontend-engineer` || `mobile-engineer`):** Strict folder ownership (`API/`+`db/`, `Web/`, `Mobile/`); no git commits by subagents.
4. **`technical-lead` (Read-Only Review Loop, Max 3 Rounds):** Comments only (never edits code) until `APPROVED`.
5. **`qa-engineer` (Simple QA Tests & Bug Loop, Max 3 Rounds):** Writes simplest focused tests (test files only), runs quality gates, and files `BUG-XXX` reports until all tests pass.
6. **Commit & PR (Orchestrator Only):** 1 clean commit per completed Story (`feat(STORY-XXX): ...`), and **1 single PR per Sprint** via `gh pr create --base Production`.
7. **`integrations-engineer` (Sprint Integrations Briefing, once per Sprint):** Writes `Business/docs/integrations/sprint-<N>-integrations.md` telling `@i-radi` which external accounts/keys the Sprint needs, how to obtain each one (researched from official docs), exact variable names, and where they go. No real secrets in git.

## Quality Gates (Run Before Every PR)
- **API:** `dotnet build API/Jadded.slnx` (0 warnings, 0 errors), then `dotnet test API/Jadded.slnx --no-build` (sequentially, never in parallel).
- **Web:** `cd Web && pnpm typecheck && pnpm lint && pnpm test && pnpm build`
- **Mobile:** `cd Mobile && npm run typecheck && npm test`
