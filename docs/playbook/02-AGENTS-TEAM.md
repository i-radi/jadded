# Agents Team & Model Policy

This project uses a specialized multi-agent workflow with strict **phase and role separation**. No agent reviews its own code. The authoritative pipeline is `.agents/skills/story-delivery-workflow/SKILL.md` (6 per-story stages + Stage 7 per-sprint integrations briefing).

---

## 1. Model Policy (Plan → Implement → Review)

| Phase | Agent | Model Tier | Write Scope |
|---|---|---|---|
| **1. Analysis & Planning** | `product-owner` | Strong, high-reasoning | `Business/` docs / Jira CSV only (never edits app code) |
| **2. Contract Freeze** | `technical-lead` | Stronger review tier | Read-only (publishes the Contract Freeze Spec) |
| **3. Implementation & Rework** | `backend-engineer` ∥ `frontend-engineer` ∥ `mobile-engineer` | Implementation tier (never lightweight) | `backend-engineer`: `API/`, `db/` · `frontend-engineer`: `Web/` · `mobile-engineer`: `Mobile/` |
| **4. Code Review Gate** | `technical-lead` | Stronger review tier (separate from implementer) | Read-only (comments only, never edits code) |
| **5. QA & Bug Triage** | `qa-engineer` | Implementation / reasoning tier | Test files only (`API/tests/`, `Web/src/**/*.test.*`, `Mobile/__tests__/`), `BUG-XXX` reports |
| **7. End-of-Sprint Integrations** | `integrations-engineer` | Strong reasoning tier | `Business/docs/integrations/`, `.github/`, deployment config, `API/src/Jadded.Infrastructure/Http/` |

### Hard Model-Separation Rules
- Always set each subagent's model tier explicitly; do not rely on inheriting a weaker tier.
- An orchestrating agent running on the review tier delegates **all** code edits and review fixes to Phase 3 agents (`backend-engineer` / `frontend-engineer` / `mobile-engineer`).
- Implementation subagents never run `git commit`, `git push`, or `gh pr create`; only the Orchestrator does (1 commit per Story, 1 PR per Sprint, never merged by agents).

---

## 2. Agent Responsibilities

### `product-owner` — Business Analyst, Story Planner & Backlog Manager
- Owns `Business/docs/` (BRD, Epics & Stories, Jira CSV).
- **Stage 1 Business Gap Gate:** checks each Story against the BRD, lists numbered gaps with recommended proposals, and waits for `@i-radi` confirmation (or states "No Business Gaps").
- Declares the **Frontend Surface** per Story: `Web`, `Mobile`, `Admin Portal (Web /admin/*)`, or `Backend-Only By Design (with justification)`.

### `backend-engineer` — Senior .NET 10, EF Core & PostgreSQL Engineer
- Scope: `API/` and `db/` only. Never touches `Web/` or `Mobile/`.
- Implements Vertical Slices, FluentValidation rules, EF Core configuration (audit/soft-delete/snake_case columns are automatic via `ApplicationDBContext.ApplyAuditAndSnakeCaseConventions`), migrations, and tests.
- Verifies with `dotnet build API/Jadded.slnx` (0 warnings, 0 errors) then `dotnet test API/Jadded.slnx --no-build`.

### `frontend-engineer` — Senior Next.js 16 / React 19 Engineer
- Scope: `Web/` only (marketplace `(marketplace)` + Admin Portal `/admin/*`). Never touches `API/`, `db/`, or `Mobile/`.
- Implements Bulletproof React feature slices, DataTable UI, HttpOnly-cookie BFF routes (`/api/auth/[action]`, `/api/proxy/[...path]`), EN/AR RTL, and Vitest tests.
- Verifies with `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.

### `mobile-engineer` — Senior React Native Expo (v54) & TypeScript Engineer
- Scope: `Mobile/` only. Never touches `API/`, `db/`, or `Web/`.
- Implements Expo Router screens, services, EN/AR native RTL, loading/empty/error states, and Jest tests.
- Verifies with `npm run typecheck` (0 errors) and `npm test`.

### `technical-lead` — Independent Code Reviewer & Software Architect (Read-Only)
- Publishes the **Contract Freeze Spec** (endpoints, JSON fields, error codes, DB impact) to all three engineers before coding starts.
- Reviews the diff for contract parity across API / Web / Mobile, architecture guardrails (`AGENTS.md`), security, RTL/i18n, and test coverage.
- Outputs **`APPROVED`** or structured Review Comments (`[Blocker|Major|Minor] file:line — issue — fix — Owner`), max 3 rounds.

### `qa-engineer` — Senior QA Automation & Bug Triage Engineer
- Runs only after `APPROVED`; writes the simplest focused test cases (test files only) and runs the quality gates sequentially.
- Files structured `BUG-XXX` reports naming the owning engineer; max 3 rounds before escalation to `@i-radi`.

### `integrations-engineer` — Third-Party Integrations & Cloud Secrets Engineer
- **Runs once at the end of every Sprint (Stage 7)** — never inside the per-story loop.
- Audits every external integration the Sprint touched (Google/Apple OAuth, Email via Resend/SMTP, Meta WhatsApp OTP, Cloudflare R2, Paymob/Kashier, Expo Push, CI/CD, EAS) and writes `Business/docs/integrations/sprint-<N>-integrations.md`.
- For each integration it researches the vendor's current official docs (`search_web`) and tells `@i-radi`: which account to create, step-by-step how to obtain each key, the exact variable name and where it goes (GitHub Secret/Variable, Cloud Run Secret Manager, `EXPO_PUBLIC_*`), a smoke-test checklist, cost/risk, and a `Needed now | next Sprint | Optional` table.
- Never writes real secrets to git; never merges PRs.
- Auth policy reminder: Google/Apple are the default sign-in; Email OTP is always-on for email/password registration; phone OTP is Meta WhatsApp only behind a DB feature flag. **No SMS OTP.**
