# `app-boilerplate` — Reusable Enterprise Application Boilerplate

A production-ready, monorepo-structured application boilerplate starting with an enterprise **Next.js (App Router) + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui + RTL** frontend designed for **.NET / ASP.NET Core** developers — complete with curated AI agent **Rules** (`AGENTS.md`, `GEMINI.md`) and **Skills** (`.agents/skills/`).

> **Monorepo Growth Plan**: Add your ASP.NET Core Web API under `backend/` and mobile app under `mobile/` in the future without restructuring `frontend/` or `.agents/`.

---

## Repository Structure

```text
app-boilerplate/
├── AGENTS.md                       # Monorepo-wide AI agent rules
├── GEMINI.md                       # Antigravity entrypoint & skill index
├── .agents/skills/                 # 11 auto-discovered AI agent skills
│   ├── add-new-feature/            # Vertical-slice feature creation runbook
│   ├── data-table/                 # Generic DataTable + per-column filters + .NET DTO contract
│   ├── dotnet-api-integration/     # ASP.NET Core OpenAPI & ProblemDetails guide
│   ├── shared-component-design/    # brand.ts + Tailwind v4 + shadcn/ui + Dark Mode + RTL
│   ├── auth-and-error-handling/    # BFF HttpOnly cookies & 4-layer errors
│   ├── react-best-practices/       # Vercel Engineering performance rules
│   ├── composition-patterns/       # Vercel scalable component composition
│   ├── web-design-guidelines/      # Vercel accessibility & UX audit rules
│   ├── bulletproof-react/          # Bulletproof React architecture conventions
│   ├── nextjs-app-architecture/    # Next.js 16+ App Router RSC patterns
│   └── shadcn/                     # Official shadcn/ui CLI & Tailwind v4 skill
├── frontend/                       # Active Next.js App Router frontend
│   ├── AGENTS.md                   # Frontend-specific always-on rules
│   ├── components.json             # shadcn/ui configuration
│   ├── eslint.config.mjs           # Enforces unidirectional architecture & env.ts
│   ├── .env.example                # Default env template (plus .env.qa/staging/production.example)
│   └── src/
│       ├── app/                    # Thin routes, BFF (/api/auth, /api/proxy), error boundaries
│       ├── config/                 # brand.ts (white-label identity) & env.ts (Zod env validation)
│       ├── components/             # ui/ (shadcn primitives) & shared/ (DataTable, toggles, states)
│       ├── features/               # Vertical slices (auth/, products/, + future features)
│       ├── hooks/                  # Shared client hooks (useDebouncedValue)
│       ├── lib/                    # http-client, table-contract, errors (ProblemDetails), auth, query
│       ├── stores/                 # Zustand global client-only UI state (LTR/RTL, dark/light theme)
│       └── proxy.ts                # Next.js 16 route protection guard
├── backend/                        # (Future) ASP.NET Core (.NET Web API)
└── mobile/                         # (Future) Mobile application
```

---

## Quick Start (Frontend)

```bash
git clone https://github.com/i-radi/app-boilerplate.git my-new-app
cd my-new-app/frontend
cp .env.example .env.local
pnpm install
pnpm dev
```

Open `http://localhost:3000`:
- **`/`** — Simple e-commerce storefront homepage with **Cards** & **Generic DataTable** view toggle (per-column filters, sorting, pagination, URL sync, LTR/RTL toggle with automatic Arabic font, Dark/Light mode).
- **`/login`** — Login page wired to `/api/auth/login` (`HttpOnly` cookie session + `ProblemDetails` field error mapping).
- **`/register`** — Registration page wired to `/api/auth/register`.

---

## White-Labeling & Multi-Environment Setup

1. **Rebrand in 2 files**:
   - Edit `frontend/src/config/brand.ts` (app name, tagline, logo path, currency/locale, footer links).
   - Edit `frontend/src/app/globals.css` (`:root` / `.dark` semantic color tokens + `--radius`).
2. **Environments (`Dev / QA / Staging / UAT / Production`)**:
   - Use `.env.qa.example`, `.env.staging.example`, or `.env.production.example` as starting points.
   - Because browser requests go through `/api/proxy/*`, `API_BASE_URL` is resolved at **server runtime** — build one artifact/container and deploy across environments by swapping environment variables.
   - `EnvironmentBadge` automatically shows `DEV` / `QA` / `STAGING` / `UAT` in non-production environments and hides in `production`.

### Connecting Your ASP.NET Core (.NET) Backend

1. Update `frontend/.env.local`:
   ```env
   API_BASE_URL=http://localhost:5000/api
   NEXT_PUBLIC_DEMO_MODE=false
   ```
2. Generate strongly-typed TypeScript contracts from your `.NET` Swagger JSON:
   ```bash
   OPENAPI_SPEC_URL=http://localhost:5000/swagger/v1/swagger.json pnpm api:generate
   ```

---

## Available Scripts (`frontend/`)

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start Next.js development server |
| `pnpm build` | Production build check |
| `pnpm typecheck` | Strict TypeScript check (`strict` + `noUncheckedIndexedAccess`) |
| `pnpm lint` | ESLint + architecture boundary & `process.env` guardrails |
| `pnpm test` | Run Vitest unit test suite |
| `pnpm format` | Format code & sort Tailwind classes with Prettier |
| `pnpm api:generate` | Generate TypeScript types from ASP.NET Core OpenAPI/Swagger |
