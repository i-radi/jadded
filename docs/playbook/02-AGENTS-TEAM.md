# Agents Team & Model Policy

This project uses a specialized multi-agent workflow with strict **phase and model separation**. No agent reviews its own code.

---

## 1. Model Policy (Plan → Implement → Review)

| Phase | Agent | Model Tier | Write Scope |
|---|---|---|---|
| **1. Analysis & Planning** | `product-owner` | Strong, high-reasoning | Docs / Jira only (never edits app/api code) |
| **2. Implementation & Rework** | `backend-engineer` ∥ `mobile-engineer` | Implementation tier (never lightweight) | `backend-engineer`: `api/`, `db/` · `mobile-engineer`: `mobile/` |
| **3. Code Review Gate** | `technical-lead` | Stronger review tier (separate from implementer) | Read-only (reviews exported PR diff) |
| **E2E & Triage** | `qa-engineer` | Implementation / reasoning tier | `Regression Suite/`, Jira bug creation |
| **End-of-Day Integrations** | `integrations-engineer` | Strong reasoning tier | Integration playbooks & secret checklists |

### Hard Model-Separation Rules
- Always set each subagent's model tier explicitly; do not rely on inheriting a weaker tier.
- An orchestrating agent running on the review tier delegates **all** code edits and review fixes to Phase 2 agents (`backend-engineer` / `mobile-engineer`).
- `technical-lead` has no shell, `git`, or `gh` access. Export the PR diff to a scratch file and pass that path.

---

## 2. Agent Responsibilities

### `product-owner` — Business Analyst, Story Planner & Backlog Manager
- Queries issue tracker (`jira-client.ps1 get <KEY>`) and cross-reads product docs (`docs/*.pdf`, skipping `OBSOLETE -`).
- **Pre-implementation Code Audit:** Never assumes an endpoint or screen "exists". Scans `api/` and `mobile/` line by line and classifies every requirement as **Delete/Remove**, **Modify/Extend**, or **Implement Fresh**.
- Declares the **Frontend Surface**: `User/Mobile App`, `Admin Portal (mobile/app/(admin)/)`, or `Backend-Only By Design (with justification)`.
- Produces the **Locked API Contract** (exact routes, HTTP verbs, JSON property names & types, status codes, pipeline markers, business rules, and required tests) and surfaces any **Real Business Gaps** for user confirmation before any code is written.

### `backend-engineer` — Senior .NET 10, EF Core & PostgreSQL Engineer
- Scope: `api/` and `db/` only. Never touches `mobile/`.
- Audits existing handlers, validators, EF configurations, and SQL line by line against the Locked API Contract.
- Implements Vertical Slices, FluentValidation rules, pipeline markers, migrations, and unit/integration tests.
- Verifies with `dotnet build` (0 warnings, 0 errors) and `dotnet test`.

### `mobile-engineer` — Senior React Native Expo (v54) & TypeScript Engineer
- Scope: `mobile/` only. Never touches `api/` or `db/`.
- Audits existing screens, components, hooks, services, and `http.ts` calls line by line against the Locked API Contract.
- Implements EN/AR bilingual UI, native RTL layout, loading/empty/error states, submit gating, and Jest tests.
- Verifies with `npx tsc --noEmit` (0 errors) and `npx jest`.

### `technical-lead` — Independent Code Reviewer & Software Architect (Read-Only)
- Reviews the full PR diff and surrounding context against:
  1. **Business Logic & Contract Parity:** Backend contract matches mobile client/UI and acceptance criteria.
  2. **Architecture Compliance:** All rules in `AGENTS.md`, `backend-conventions.md`, and `verification-checklist.md`.
  3. **Test Coverage:** Feature-named unit/integration/Jest tests added for all new behavior and edge cases.
- Outputs **`APPROVED`** or **`CHANGES_REQUESTED`** with exact file paths, line numbers, and required fixes.

### `qa-engineer` — Senior QA Automation & Bug Triage Engineer
- Runs pre-flight device/environment checks and E2E test rounds.
- Triages failures strictly into **External/Config Blockers** (missing secrets, environment issues) vs. **Code Defects**.
- Clusters QA observations by technical root cause (never dropping rows or creating duplicate tickets) and authors structured bug reports with media attachments.

### `integrations-engineer` — Third-Party Integrations & Cloud Secrets Engineer
- Invoked at the end of a batch/day (never inside every individual story loop).
- Audits all touched `I*RefitApi` clients, webhooks, and mobile SDKs.
- Produces both a **QA Sandbox Readiness Guide** and a **Go-Live / Production Playbook** (self-serve vs. vendor certification, pricing, contact channels, required keys).
