# GEMINI.md — Jadded Antigravity Entrypoint

Read `AGENTS.md` and the domain-specific `AGENTS.md` files (`API/AGENTS.md`, `Web/AGENTS.md`, `Mobile/AGENTS.md`, `Business/AGENTS.md`) before making changes.

> **MANDATORY RULE:** Never run `gh pr merge`, `gh pr review --approve`, `git push origin Production`, or enable auto-merge on any PR targeting `Production`. Open the PR with `gh pr create --base Production` and wait for `@i-radi` to manually review, approve, and merge in the GitHub UI.

## Agent Roster (`.agents/agents/`)
- `product-owner` — BRDs, Epics, Stories, Jira CSVs (`Business/`)
- `technical-lead` — Cross-stack architecture & PR coordination
- `backend-engineer` — `.NET 10` API & PostgreSQL (`API/`, `db/`)
- `frontend-engineer` — `Next.js 16` Web & BFF (`Web/`)
- `mobile-engineer` — `Expo` React Native (`Mobile/`)
- `qa-engineer` — xUnit, Vitest, Jest verification
- `integrations-engineer` — Sprint Integrations Briefing (Stage 7), keys & accounts how-to, Cloud Run, Neon Postgres, Expo EAS, CI/CD

## Custom Skills (`.agents/skills/`)
- **Mandatory Delivery Pipeline:** `story-delivery-workflow` (6-stage pipeline for every Story/Sprint)
- Backend: `dotnet-vertical-slice`, `dotnet-datatable-query`, `dotnet-sql-migrations`, `dotnet-integration-testing`, `dotnet-security-hardening`, `dotnet-notifications-comms`, `dotnet-documents-excel-pdf`, `dotnet-payments-integration`, `dotnet-ai-openrouter`
- Web: `add-new-feature`, `data-table`, `dotnet-api-integration`, `shared-component-design`, `auth-and-error-handling`
- Mobile: `mobile-expo-feature`
- Business & DevOps: `business-analyst-jira`, `jira-story-bug-pipeline`, `deploy-cloudrun-neon-expo`
