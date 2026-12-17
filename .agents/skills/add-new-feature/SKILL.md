---
name: add-new-feature
description: >-
  Use this skill whenever adding a new business feature, vertical slice, or page
  in frontend/src/features/. Guides folder structure, Zod schemas, API layer,
  TanStack Query hooks, Server/Client components, RTL styling, error/loading states, and tests.
---

# Add a New Feature (Bulletproof React Vertical Slice)

Follow this runbook for every new business feature in `frontend/`. Think of each folder in `src/features/<feature-name>/` as a **.NET Vertical Slice**.

## 1. Create the Feature Slice Structure

```text
frontend/src/features/<feature-name>/
├── api/
│   ├── <feature>-api.ts        # Typed HTTP functions using @/lib/api/http-client
│   └── query-keys.ts           # Hierarchical TanStack Query key factory
├── components/
│   └── <FeatureComponent>.tsx  # Feature-local UI components (push 'use client' to leaves)
├── hooks/
│   ├── use-<entities>.ts       # useQuery hooks
│   └── use-create-<entity>.ts  # useMutation hooks with cache invalidation
├── schemas/
│   └── <feature>-schema.ts     # Zod schemas + inferred TypeScript types
├── types/
│   └── index.ts                # Domain DTOs / view models
└── index.ts                    # Public API of the slice (export only what src/app needs)
```

## 2. Step-by-Step Implementation Checklist

1. **Define Schemas & Types (`schemas/` & `types/`)**:
   - Define Zod schemas for request/response validation and form validation.
   - Derive types with `z.infer<typeof mySchema>` instead of duplicating interfaces.
2. **Build the API Module (`api/`)**:
   - Never call `fetch()` directly in components. Use `apiClient` from `@/lib/api/http-client`.
   - Define a query key factory in `api/query-keys.ts`:
     ```ts
     export const productKeys = {
       all: ["products"] as const,
       lists: () => [...productKeys.all, "list"] as const,
       list: (filters: Record<string, unknown>) => [...productKeys.lists(), filters] as const,
       details: () => [...productKeys.all, "detail"] as const,
       detail: (id: string) => [...productKeys.details(), id] as const,
     };
     ```
3. **Create Query / Mutation Hooks (`hooks/`)**:
   - Wrap `useQuery` and `useMutation` in feature-local hooks.
   - On mutation success, invalidate the relevant key factory (`queryClient.invalidateQueries({ queryKey: ... })`) and show a `sonner` toast.
   - On form mutation error, call `applyServerValidationErrors(error, form.setError)` from `@/lib/errors/error-handler`.
4. **Build Components (`components/`)**:
   - Keep components **Server Components** unless they need hooks or browser events.
   - Use `@/components/ui/*` primitives and `@/components/shared/*` composites.
   - Use **Tailwind CSS v4 semantic tokens** and **RTL-safe logical properties** (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`, `rtl:rotate-180`).
5. **Wire the Route in `src/app/`**:
   - Keep `page.tsx` thin: parse `params`/`searchParams`, wrap async sections in `<Suspense fallback={...}>`, and render components exported from `@/features/<feature-name>`.
   - Add `loading.tsx` and `error.tsx` if the route group doesn't already provide them.
6. **Respect Boundaries**:
   - NEVER import from another feature (`@/features/<other>`).
   - NEVER read `process.env` directly (import from `@/config/env`).
7. **Verify**:
   - Add unit tests for schemas, mappers, or complex hooks (`*.test.ts`).
   - Run `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.
