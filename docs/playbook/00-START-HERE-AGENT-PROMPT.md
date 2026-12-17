# Start Here — Master Prompt for AI Agents

Use this prompt when starting a **new project** from `starter-template/`. Copy everything inside the block below and replace the `<PLACEHOLDERS>` with your new project's details.

---

```markdown
You are building a new full-stack application based on the `AppBoilerplate/starter-template` template.

## Project Configuration
- **Project / Solution Name:** `<MyApp>` (replace `RadiBoilerplate` across namespaces, `.slnx`, `.csproj`, `docker-compose.yml`, CI workflows, and test fixtures).
- **Primary Domain:** `<Describe your product domain, user roles, and core entities>`.
- **Database:** PostgreSQL 17 (via `db/baseline/baseline.sql` + numbered `db/migrations/NNNN_*.sql`).
- **Backend:** `.NET 10` Vertical Slice Architecture + MediatR + FluentValidation + EF Core + Hangfire + Refit (`api/`).
- **Mobile & Web:** `React Native Expo v54` + `Expo Router` + `TypeScript` + bilingual `EN/AR` native RTL (`mobile/`).

## Mandatory Reading Order (Read Before Writing Any Code)
1. `docs-playbook/01-ARCHITECTURE-GUIDE.md` — System architecture, Vertical Slices, Request Pipeline, DB migrations, Mobile/Web layout.
2. `docs-playbook/02-AGENTS-TEAM.md` — Agent roles (`product-owner`, `backend-engineer`, `mobile-engineer`, `technical-lead`, `qa-engineer`, `integrations-engineer`) & 3-phase Model Policy.
3. `docs-playbook/03-RULES-AND-STANDARDS.md` — Non-negotiable coding, validation, persistence, security, RTL, and Git/PR rules.
4. `docs-playbook/04-SKILLS-PLAYBOOK.md` — Request Pipeline marker matrix, Serilog logging, integration testing, and story/bug workflows.
5. `docs-playbook/05-PATTERNS-AND-UTILITIES-CATALOG.md` — How to use `KeysetCursor`, `PagedResult`, `ResponseHandler`, `DataQueue`, `DataTable`, `http.ts`, and Architecture Guardrail tests.

## First-Time Bootstrap Checklist
1. Copy `starter-template/` into your new repository folder.
2. Rename `RadiBoilerplate` -> `<MyApp>` in `api/` (`RadiBoilerplate.slnx`, project folders, `.csproj` files, `namespace` declarations, and `RADIBOILERPLATE_TEST_DB`).
3. Update `mobile/app.config.js` and `mobile/package.json` with your app name, slug, bundle ID, and scheme.
4. Copy `.env.example` to `.env` (and `mobile/.env.example` to `mobile/.env`), setting `ConnectionStrings__DefaultConnection`, `Auth__SigningKey`, `Secrets__EncryptionKey`, and `EXPO_PUBLIC_API_URL`.
5. Start PostgreSQL 17 (`docker compose up -d postgres`) and verify:
   - Backend: `dotnet build api/<MyApp>.slnx` (must be 0 warnings, 0 errors) and `dotnet test api/<MyApp>.slnx --no-build`.
   - Mobile: from `mobile/`, run `npm install`, `npx tsc --noEmit` (0 errors), and `npx jest`.
6. Follow `AGENTS.md` and `.agents/` for every feature slice going forward.
```

---

## Quick Directory Map of `AppBoilerplate/`

| Path | Purpose |
|---|---|
| `docs-playbook/` | Standalone Markdown reference for any AI agent or developer |
| `starter-template/AGENTS.md` | Root agent instructions enforced in the repository |
| `starter-template/.agents/` | Agent personas, rules, skills, and Jira/PR automation scripts |
| `starter-template/api/` | `.NET 10` solution (`RadiBoilerplate.slnx`) with full pipeline, persistence, jobs, Refit, and architecture tests |
| `starter-template/mobile/` | `Expo v54` + `TypeScript` app with `http.ts`, `EN/AR` RTL, `DataQueue`, `DataTable`, `useKeysetPagination`, and Jest tests |
| `starter-template/db/` | PostgreSQL 17 `baseline/baseline.sql`, `baseline/seed.sql`, and `migrations/` |
| `starter-template/docker/` | Container database initialization script |
| `starter-template/.github/` | CI workflow (`Postgres 17` + `.NET 10` + `mobile` `tsc` & `jest`) |
