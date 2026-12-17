---
name: auth-and-error-handling
description: >-
  Use this skill when working on authentication, JWT/refresh token handling,
  protected routes, role/permission checks, or global/route error boundaries
  in frontend/.
---

# Auth, Tokens & 4-Layer Error Handling

## 1. BFF Token Architecture (Zero `localStorage` Tokens)

1. **Login / Register** (`POST /api/auth/login`, `POST /api/auth/register`):
   - Client submits credentials to Next.js BFF Route Handler (never directly to `.NET` with browser-stored tokens).
   - BFF forwards to ASP.NET Core API (or uses demo fallback when `NEXT_PUBLIC_DEMO_MODE=true`), receives `{ accessToken, refreshToken, user }`, and stores tokens in `HttpOnly; SameSite=Lax; Path=/` cookies (`Secure` in production).
2. **Authenticated API Requests** (`/api/proxy/[...path]`):
   - Reads `access_token` cookie server-side and attaches `Authorization: Bearer <token>`.
   - On `401 Unauthorized`, attempts a refresh call to the `.NET` refresh endpoint using `refresh_token`, rotates cookies, and retries the original request transparently.
   - If refresh fails, clears cookies and returns `401` so the client redirects to `/login`.
3. **Route Protection (`src/proxy.ts` / `src/middleware.ts`)**:
   - Protects routes under `/dashboard` and `/account` by checking for the presence of the session cookie, redirecting unauthenticated requests to `/login?redirect=<path>`.

## 2. 4-Layer Exception Architecture

1. **Layer 1 — Network / API Normalization (`src/lib/errors/problem-details.ts`)**:
   - Converts HTTP failures, network timeouts, and ASP.NET Core `ProblemDetails` into a single `AppError` class with `code`, `status`, `message`, `traceId`, and `fieldErrors`.
2. **Layer 2 — Form Field Errors (`applyServerValidationErrors`)**:
   - Maps `AppError.fieldErrors` onto `react-hook-form` fields; falls back to form-level root error or toast if non-field error.
3. **Layer 3 — TanStack Query Global Handler (`src/lib/query/query-client.ts`)**:
   - Retries transient `5xx`/network errors (max 2), never retries `4xx` errors.
   - Surfaces unhandled mutation errors via `sonner` toast with `traceId` for support debugging.
4. **Layer 4 — React Error Boundaries (`src/app/error.tsx`, `src/app/global-error.tsx`)**:
   - Catches unexpected rendering exceptions, renders `<ErrorState />` with a **Try Again** (`reset()`) button, and never exposes raw stack traces in production.
