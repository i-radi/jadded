# Monorepo Workspace Rules (`app-boilerplate`)

This repository is a reusable full-stack application boilerplate designed to house:
- `frontend/` — Next.js (App Router) + React + TypeScript + Tailwind CSS v4 + shadcn/ui (active)
- `backend/` — ASP.NET Core (.NET Web API) *(planned — add in future)*
- `mobile/` — Mobile application *(planned — add in future)*

## Global Engineering Principles
1. **Plan Before Coding Complex Changes**: For multi-file features, outline the vertical slice (types/schemas, API contract, state/hooks, UI, error/loading states, tests) before editing.
2. **Never Commit Secrets**: All environment variables belong in `.env.local` (gitignored) and must be documented in `.env.example`.
3. **Contract-First Integration**: Frontend and backend communicate through versioned OpenAPI/Swagger contracts and RFC 7807 `ProblemDetails` error responses.
4. **Use Workspace Skills**: Before implementing new features, shared components, API integrations, or auth/error changes, check and activate the relevant skill in `.agents/skills/`.
5. **Keep Scopes Isolated**: Frontend rules live in `frontend/AGENTS.md`. Do not mix frontend build configs into the repository root when `backend/` and `mobile/` are added.
