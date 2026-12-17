# `app-boilerplate` — Reusable Enterprise Application Boilerplate

A production-ready, monorepo-structured application boilerplate starting with an enterprise **Next.js (App Router) + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui + RTL** frontend designed for **.NET / ASP.NET Core** developers — complete with curated AI agent **Rules** (`AGENTS.md`, `GEMINI.md`) and **Skills** (`.agents/skills/`).

> **Monorepo Growth Plan**: Add your ASP.NET Core Web API under `backend/` and mobile app under `mobile/` in the future without restructuring `frontend/` or `.agents/`.

---

## Repository Structure

```text
app-boilerplate/
├── AGENTS.md                       # Monorepo-wide AI agent rules
├── GEMINI.md                       # Antigravity entrypoint & skill index
├── .agents/skills/                 # 10 auto-discovered AI agent skills
│   ├── add-new-feature/            # Vertical-slice feature creation runbook
│   ├── dotnet-api-integration/     # ASP.NET Core OpenAPI & ProblemDetails guide
│   ├── shared-component-design/    # Tailwind v4 + shadcn/ui + RTL + Rule of 3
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
│   ├── .env.example                # Documented server & public env vars
│   └── src/
│       ├── app/                    # Thin routes, BFF (/api/auth, /api/proxy), error boundaries
│       ├── config/env.ts           # Zod-validated environment config (@t3-oss/env-nextjs)
│       ├── components/             # ui/ (shadcn primitives) & shared/ (composites)
│       ├── features/               # Vertical slices (auth/, products/, + future features)
│       ├── lib/                    # http-client, errors (ProblemDetails), auth session, query
│       ├── stores/                 # Zustand global client-only UI state (LTR/RTL, sidebar)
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
- **`/`** — Simple e-commerce storefront homepage (view products, filter by category, search, toggle LTR/RTL).
- **`/login`** — Login page wired to `/api/auth/login` (`HttpOnly` cookie session + `ProblemDetails` field error mapping).
- **`/register`** — Registration page wired to `/api/auth/register`.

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
