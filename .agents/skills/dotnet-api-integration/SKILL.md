---
name: dotnet-api-integration
description: >-
  Use this skill when connecting Next.js frontend features to an ASP.NET Core (.NET)
  Web API: generating OpenAPI TypeScript types, handling RFC 7807 ProblemDetails and
  FluentValidation errors, pagination DTOs, and correlation IDs.
---

# ASP.NET Core (.NET) API Integration Guide

## 1. OpenAPI / Swagger Contract Generation

Keep frontend DTOs in sync with your `.NET` Web API Swagger spec:

```bash
# Inside frontend/
OPENAPI_SPEC_URL=http://localhost:5000/swagger/v1/swagger.json pnpm api:generate
```

This generates `frontend/src/types/api.generated.ts` via `openapi-typescript`. Re-run whenever backend controllers or DTOs change.

## 2. Server-Side vs. Client-Side Calls

- **From Client Components (`'use client'`)**:
  Always call `/api/proxy/<dotnet-route>` via `apiClient` (default base `/api/proxy`). The Next.js BFF Route Handler reads the `HttpOnly` access token cookie, attaches `Authorization: Bearer <token>`, forwards `X-Correlation-Id`, and handles silent `401` refresh.
- **From Server Components / Server Actions**:
  Use `serverApiClient` (or pass `{ server: true }`) which calls `env.API_BASE_URL` directly with the token from `getAccessToken()`.

## 3. Handling ASP.NET Core `ProblemDetails` (RFC 7807)

ASP.NET Core returns `application/problem+json` for errors, and `ValidationProblemDetails` for FluentValidation / ModelState failures:

```json
{
  "type": "https://tools.ietf.org/html/rfc9110#section-15.5.1",
  "title": "One or more validation errors occurred.",
  "status": 400,
  "traceId": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-00",
  "errors": {
    "Email": ["Email is already registered."],
    "Password": ["Password must be at least 8 characters."]
  }
}
```

- `http-client.ts` automatically parses this into an `AppError` with `fieldErrors` normalized to **camelCase** (`Email` -> `email`, `Address.ZipCode` -> `address.zipCode`) so it matches React Hook Form field names.
- In form submit handlers, always call:
  ```ts
  import { applyServerValidationErrors } from "@/lib/errors/error-handler";
  applyServerValidationErrors(error, form.setError);
  ```

## 4. Standard Pagination, Sorting & Per-Column Filtering Contract

- Always use `DataTableQueryParams`, `serializeTableQueryParams()`, and `toTableRequestBody()` from `@/lib/table/table-contract`.
- Response wrappers must match `PaginatedResponse<T>` (`items`, `page`, `pageSize`, `totalCount`, `totalPages`) from `@/types/common`.
- See the **`data-table`** skill (`.agents/skills/data-table/SKILL.md`) for the matching C# `PagedQueryRequest`, `ColumnFilterRuleDto`, and `PagedResult<T>` contracts.

