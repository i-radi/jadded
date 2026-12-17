# GEMINI.md — RadiBoilerplate Antigravity Entrypoint

Read `AGENTS.md` and the domain-specific `AGENTS.md` files (`API/AGENTS.md`, `Web/AGENTS.md`, `Mobile/AGENTS.md`, `Business/AGENTS.md`) before making changes.

## Agent Roster (`.agents/agents/`)
- `product-owner` — BRDs, Epics, Stories, Jira CSVs (`Business/`)
- `technical-lead` — Cross-stack architecture & PR coordination
- `backend-engineer` — `.NET 10` API & PostgreSQL (`API/`, `db/`)
- `frontend-engineer` — `Next.js 16` Web & BFF (`Web/`)
- `mobile-engineer` — `Expo` React Native (`Mobile/`)
- `qa-engineer` — xUnit, Vitest, Jest verification
- `integrations-engineer` — Cloud Run, Neon Postgres, Expo EAS, CI/CD

## Custom Skills (`.agents/skills/`)
- Backend: `dotnet-vertical-slice`, `dotnet-datatable-query`, `dotnet-sql-migrations`, `dotnet-integration-testing`
- Web: `add-new-feature`, `data-table`, `dotnet-api-integration`, `shared-component-design`, `auth-and-error-handling`
- Mobile: `mobile-expo-feature`
- Business & DevOps: `business-analyst-jira`, `jira-story-bug-pipeline`, `deploy-cloudrun-neon-expo`
