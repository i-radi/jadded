# Frontend Architecture & Engineering Rules (`Web/`)

Stack: **Next.js 16 (App Router)** · **React 19** · **TypeScript (strict)** · **Tailwind CSS v4** · **shadcn/ui** · **TanStack Query** · **Zustand** · **React Hook Form + Zod** · **Vitest**.
Architecture: **Bulletproof React (Vertical Slice / Feature-Based)** — designed for large, complex enterprise apps backed by **RadiBoilerplate .NET 10 Web APIs**.

---

## 1. Strict Architecture Boundaries (Unidirectional Flow)

```text
src/app/         (Routes, layouts, BFF Route Handlers, error/loading boundaries)
    │
    ▼
src/features/*   (Isolated business vertical slices: api, components, hooks, schemas, types)
    │
    ▼
src/components/  (ui/ primitives & shared/ composites)
src/lib/         (http-client, errors, auth, query, utils)
src/stores/      (global client-only UI state)
src/config/      (typed env.ts & app constants)
```

**Mandatory Boundary Rules (enforced by ESLint):**
1. **No cross-feature imports**: `src/features/A/*` MUST NEVER import from `src/features/B/*`. Compose multiple features together inside `src/app/` pages, or promote genuinely shared domain-agnostic code to `src/components/shared/` or `src/lib/`.
2. **No upward imports**: `src/components/*`, `src/lib/*`, `src/stores/*`, and `src/config/*` MUST NEVER import from `src/features/*` or `src/app/*`.
3. **Thin Pages**: Files in `src/app/**/page.tsx` are thin compositors — they parse `params`/`searchParams`, compose Server/Client feature components, and place `<Suspense>` boundaries. Business logic and forms belong in `src/features/<name>/`.

---

## 2. Server Components vs. Client Components

- Every component is a **Server Component by default**.
- Only add `'use client'` when a component uses React hooks (`useState`, `useEffect`, `useQuery`, `useForm`), browser APIs, or DOM event handlers (`onClick`, `onChange`).
- **Push `'use client'` to the leaf nodes**: keep page shells, headers, and static layouts as Server Components; wrap only interactive islands (forms, filter bars, modals) as Client Components.
- Never import server-only modules (`src/lib/auth/session.ts`, `server-only` files) inside `'use client'` files.

---

## 3. State Management Taxonomy (Strict Separation)

Choose the right tool for each category of state — **never mirror server/API data in Zustand or `useState`**:
1. **URL State (`nuqs` / `searchParams`)**: Filters, search queries, pagination, sorting, active tabs (shareable & bookmarkable). Use `useUrlDataTableState()` (inside `<Suspense>`) for DataTables.
2. **Server State (`TanStack Query`)**: All data fetched from or mutated on the `.NET` API. Define query keys in `src/features/<name>/api/query-keys.ts` and custom hooks in `src/features/<name>/hooks/`. Use `placeholderData: keepPreviousData` on paginated queries.
3. **Form State (`React Hook Form` + `Zod`)**: All user forms. Validate client-side with Zod and map server `ValidationProblemDetails` onto form fields via `applyServerValidationErrors()`.
4. **Local UI State (`useState` / `useReducer`)**: Dialog open/close, local toggles, temporary input state.
5. **Global Client UI State (`Zustand` in `src/stores/`)**: Strictly cross-cutting UI state (sidebar collapse, RTL/LTR direction, Dark/Light theme). Always use atomic selectors (`useUiStore((s) => s.dir)`).
6. **Avoid `useEffect` for derived state or data fetching**: Compute derived values during render; fetch data in Server Components or TanStack Query.

---

## 4. API Layer, Tokens & Security

- **Never call raw `fetch()` inside UI components**. All HTTP calls go through `apiClient` (`src/lib/api/http-client.ts`) inside `src/features/<name>/api/`.
- **Never store JWT access or refresh tokens in `localStorage` or `sessionStorage`**.
- Use the **BFF (Backend-for-Frontend)** pattern:
  - `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, `/api/auth/refresh`, `/api/auth/me` manage `HttpOnly; Secure; SameSite=Lax` cookies.
  - Client Components call `/api/proxy/[...path]`, which attaches `Authorization: Bearer <token>` server-side and performs transparent silent refresh on `401 Unauthorized`.

---

## 5. Centralized Error & Exception Handling

Handle errors across 4 predictable layers:
1. **API Normalization**: `http-client.ts` parses ASP.NET Core RFC 7807 `ProblemDetails` & `ValidationProblemDetails` into a typed `AppError` (preserving `status`, `code`, `traceId`, and `fieldErrors`).
2. **Form Validation**: Use `applyServerValidationErrors(error, form.setError)` so `.NET` FluentValidation/ModelState errors appear directly under the matching input fields.
3. **Global Mutation / Query Errors**: `QueryClient` handles unexpected mutation failures via `sonner` toast notifications and handles `401` session expiration consistently.
4. **React Error Boundaries**: Every route group has `error.tsx` + root `global-error.tsx` + `not-found.tsx`, displaying a friendly fallback and `traceId` without leaking stack traces in production.

---

## 6. Environment Variables & Multi-Environment Configuration

- **NEVER read `process.env` directly** in application code (enforced by ESLint).
- Always import validated variables from `@/config/env` (`src/config/env.ts`, powered by `@t3-oss/env-nextjs` + `zod`).
- **Build Once, Deploy Anywhere**: `API_BASE_URL` and `API_TIMEOUT_MS` are server-only and read at runtime inside BFF routes (`/api/proxy/*`, `/api/auth/*`), so a single build can be promoted across `development`, `qa`, `staging`, `uat`, and `production` (`NEXT_PUBLIC_APP_ENV`) without rebuilding.
- Server-only secrets have no prefix (`API_BASE_URL`, `API_TIMEOUT_MS`); browser-exposed values MUST start with `NEXT_PUBLIC_`.

---

## 7. Visual Identity, Tailwind CSS v4, shadcn/ui & RTL-First Styling

- **Single-Place Rebranding**: Edit `src/config/brand.ts` (brand name, logo, currency/locale, footer links) and `src/app/globals.css` (`:root` / `.dark` semantic tokens & `--radius`) when starting a new app.
- **Semantic Design Tokens Only**: Use CSS-first Tailwind v4 `@theme inline` tokens (`bg-background`, `text-foreground`, `bg-primary`, `text-muted-foreground`, `border-border`, `text-destructive`, `text-success`, `text-warning`, `text-info`). Do **not** hardcode hex/RGB colors in components.
- **Class Composition**: Always use `cn()` (`@/lib/utils/cn`) for conditional class merging and `cva` (`class-variance-authority`) for component variants.
- **RTL-First Logical Properties & Arabic Typography (Mandatory)**:
  - Use `ms-*` / `me-*` instead of `ml-*` / `mr-*`.
  - Use `ps-*` / `pe-*` instead of `pl-*` / `pr-*`.
  - Use `start-*` / `end-*` instead of `left-*` / `right-*`.
  - Use `text-start` / `text-end` instead of `text-left` / `text-right`.
  - Use `border-s` / `border-e` and `rounded-s-*` / `rounded-e-*` instead of physical left/right equivalents.
  - Mirror directional icons (arrows, chevrons) with `rtl:rotate-180`.
  - `Cairo` activates automatically in `globals.css` whenever `dir="rtl"`.
- **Shared Component Promotion (Rule of 3)**:
  - Used in 1 feature → keep inside `src/features/<name>/components/`.
  - Generic UI primitive (`Button`, `Input`, `Select`, `Checkbox`, `Table`, `Card`, `Badge`, `Alert`) → `src/components/ui/` (via `shadcn/ui`).
  - Domain-agnostic composite reused across 2–3+ features (`DataTable`, `ErrorState`, `EmptyState`, `ThemeToggle`, `DirectionToggle`, `EnvironmentBadge`) → `src/components/shared/`.

---

## 8. Generic Data Tables

- **NEVER build ad-hoc `<table>` views for entity lists**. Always use `<DataTable<TData, TValue> />` from `@/components/shared/data-table`.
- Configure per-column filters via `column.meta.filterVariant` (`"text" | "select" | "numberRange" | "dateRange" | "boolean"`).
- Use `mode="server"` with `useUrlDataTableState()` + `serializeTableQueryParams()` from `@/lib/table/table-contract` for ASP.NET Core paginated APIs (see `.agents/skills/data-table/SKILL.md`).

---

## 9. TypeScript & Quality Gates

- `strict: true` and `noUncheckedIndexedAccess: true` are mandatory. Never use `any` (use `unknown` + Zod narrowing).
- Before considering any task done, run:
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm test`
  - `pnpm build`
