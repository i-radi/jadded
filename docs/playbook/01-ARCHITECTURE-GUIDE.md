# Architecture Guide (Backend + Database + Mobile/Web)

This document describes the complete full-stack architecture of the `starter-template/` application.

---

## 1. Backend Architecture (`.NET 10`, Vertical Slice + MediatR)

Located in `api/` (`RadiBoilerplate.slnx`), backed by PostgreSQL 17 via Entity Framework Core (`IApplicationDBContext`).

```text
RadiBoilerplate.Api  ──►  RadiBoilerplate.Application  ──►  RadiBoilerplate.Domain
       │                      ▲
       ├──►  RadiBoilerplate.Persistence ───────┘
       ├──►  RadiBoilerplate.Infrastructure ────┤
       └──►  RadiBoilerplate.BackgroundJobs ────┘
```

| Project | Responsibility | Key Contents |
|---|---|---|
| `RadiBoilerplate.Domain` | Pure business entities, enums, value objects, domain rules. **Zero I/O, zero external dependencies, zero `DateTime.UtcNow`** (clock values are passed in). | `Commons/` (`BaseEntity`, `BaseAuditableEntity`, `BaseSoftDeleteAuditableEntity`, `IAppendOnlyEntity`, `IEphemeralEntity`, `ApiErrorCodes`), `Pipeline/`, `Logging/`, `Workflows/`, feature domain folders |
| `RadiBoilerplate.Application` | Vertical slices (`Features/<Feature>/`), MediatR request handlers, FluentValidation validators, pipeline behaviors, shared abstractions. | `Features/<Feature>/*Handler.cs`, `Common/Bases/` (`ResponseHandler`, `Response<T>`), `Common/Behaviors/`, `Common/Interfaces/` |
| `RadiBoilerplate.Persistence` | EF Core PostgreSQL access (`ApplicationDBContext`), configurations, interceptors, distributed locks, idempotency store, DB error logging, `DatabaseMigrator`. | `Context/`, `Configurations/`, `Interceptors/`, `Logging/`, `Resources/`, `DatabaseMigrator.cs` |
| `RadiBoilerplate.Infrastructure` | Third-party external integrations (Refit HTTP clients + Polly resilience + redacted logging), AES-GCM secret protection, local/S3 file storage. | `Http/` (`I*RefitApi`, `ExternalHttpLoggingHandler`, `ExternalHttpResilienceExtensions`), `Security/`, `Files/` |
| `RadiBoilerplate.BackgroundJobs` | Hangfire scheduling, PostgreSQL job storage, after-response `BackgroundWorkQueue`, `DistributedJobRunner`, `JobsHealthCheck`, recurring maintenance jobs. | `HangfireJobScheduler.cs`, `DistributedJobRunner.cs`, `*Job.cs` |
| `RadiBoilerplate.Api` | Thin HTTP presentation layer: controllers (`AppControllerBase`), JWT authentication, Swagger/OpenAPI, middleware, exception handler, health checks. | `Controllers/`, `Program.cs`, `Http/`, `Authentication/` |
| `RadiBoilerplate.Tests` | Unit & Architecture Guardrail tests (`Unit/`) + real PostgreSQL API/DB tests (`Integration/`). | `Unit/Architecture/`, `Unit/Pipeline/`, `Unit/Database/`, `Integration/` |

---

## 2. End-to-End Request Lifecycle & Pipeline

```text
HTTP Request
  ├── AllowedHostsMiddleware            (Host header filter; /health/* exempt)
  ├── ForwardedHeaders
  ├── RequestContextLoggingMiddleware   (TraceId, X-Idempotency-Key log scope)
  ├── ExceptionHandler (ApiExceptionHandler)
  ├── ResponseCompression               (skipped for token routes)
  ├── InboundWebhookLoggingMiddleware   (Logs FULL redacted req/res for 3rd-party webhooks)
  ├── UseAuthentication -> UserLoggingScopeMiddleware -> UseRateLimiter -> UseAuthorization
  ├── Controller (AppControllerBase)
  │
  ▼ Mediator.Send(request, ct)
  ├── 1. ValidationBehavior<,>          (FluentValidation AbstractValidator<TRequest>)
  ├── 2. DistributedLockBehavior<,>     [IDistributedLockRequest] (PostgreSQL operation_locks)
  ├── 3. IdempotencyBehavior<,>         [IIdempotentRequest] (X-Idempotency-Key: pending reserve -> JSONB replay)
  ├── 4. TransactionalBehavior<,>       [ITransactionalRequest] (SingleAttemptExecutionStrategy DB transaction)
  └── 5. Handler.Handle(request, ct)
```

### Key Pipeline Guarantees
1. **No Redis Required:** Cross-container distributed locks (`operation_locks`), idempotency (`idempotency_records`), and Hangfire recurring jobs (`hangfire` schema) all run atomically on PostgreSQL 17.
2. **Validation First:** `ValidationBehavior` runs before locks, idempotency, and handlers. Input checks never live inside `Handle(...)`.
3. **Retry Safety:** `ApplicationDBContext` uses `EnableRetryOnFailure` for standalone reads/writes, while `TransactionalBehavior` uses `SingleAttemptExecutionStrategy` so a transaction is **never** retried blindly after a partial external call.
4. **Failure Commit vs Rollback:**
   - Throwing an exception inside `ITransactionalRequest` rolls back the transaction.
   - Returning a failure `Response<T>` commits whatever was staged before the return (useful for recording declined payment attempts).
   - Implementing `IRollbackOnFailure` (instead of `ITransactionalRequest`) forces a rollback even when returning a failure `Response<T>`.
5. **Idempotency Reservations:**
   - Inserts a `pending` row in `idempotency_records` before running the handler.
   - Same key + different request/payload hash -> `409 IDEMPOTENCY_CONFLICT`.
   - Same key + still `pending` -> `409 IDEMPOTENCY_IN_PROGRESS`.
   - Same key + `completed` -> replays stored JSONB response with `X-Idempotency-Replayed: true`.
   - On failure/exception -> pending reservation is released so the client can safely retry.

---

## 3. Database Architecture (`db/`)

- **No EF Core Migrations:** Schema is managed with pure SQL for full PostgreSQL 17 control (partial indexes, triggers, `CHECK` constraints, sequences).
- **`db/baseline/baseline.sql` + `db/baseline/seed.sql`:** Builds an empty database from scratch.
- **`db/migrations/NNNN_<meaningful_name>.sql`:** Sequential migrations applied automatically on startup by `DatabaseMigrator` and tracked in `schema_migrations`.
- **Rules:**
  - Never edit `baseline.sql` for changes an existing database needs — always add `highest + 1` migration.
  - Every unique index on an `ISoftDeletableEntity` must be partial: `WHERE is_deleted = false` in SQL and `.HasFilter("is_deleted = false")` in EF Core.
  - Append-only tables (`audit_log`, financial ledgers) have `BEFORE UPDATE OR DELETE` PostgreSQL triggers raising `P0001` and implement `IAppendOnlyEntity` in C#.

---

## 4. Mobile & Web Architecture (`mobile/`, Expo v54 + TypeScript)

- **Framework:** React Native Expo v54 + Expo Router (`mobile/app/` for routes, while the workspace directory is `mobile/`).
- **API Client (`mobile/lib/api/http.ts`):**
  - `apiFetch<T>` never throws; returns `ApiResponse<T>` (`{ success: true, data } | { success: false, error }`).
  - `callApi<T>` throws `ApiRequestError(code, message, details)` for imperative flows.
  - Single-flight token refresh: 10 concurrent `401` responses trigger **one** `/api/auth/refresh` call.
  - Exposes `onHeaders` callback so pagination hooks can read `X-Next-Cursor`.
- **Bilingual EN/AR + Native RTL (`mobile/lib/i18n/`):**
  - Every UI string has both `en` and `ar` keys verified by `translations.test.ts`.
  - Layout mirroring relies strictly on native `I18nManager.isRTL` + `rtlText(isRTL)` / `rtlFlipIcon(isRTL)`. Manual `flexDirection: 'row-reverse'` is banned and enforced by `app-wide-i18n-rtl.test.ts`.
- **Data Lists, Queues & Tables (`mobile/components/data/`):**
  - `DataQueue<T>`: Card-based operational queue (`FlatList`, pull-to-refresh, filter header, row actions with optional reason modal, cursor pagination).
  - `DataTable<T>`: Responsive tabular view with typed columns, sorting, horizontal scroll on narrow viewports, and cursor/offset pagination footer.
  - `useKeysetPagination`: Hook wired directly to `X-Next-Cursor`.

---

## 5. Recipe: Adding a Full-Stack Vertical Slice

1. **Database:** Add `db/migrations/NNNN_<feature>.sql` (with `WHERE is_deleted = false` on any unique index for soft-deletable rows).
2. **Domain:** Add/update entity in `RadiBoilerplate.Domain/<Area>/`.
3. **Persistence:** Add `DbSet` to `IApplicationDBContext` & `ApplicationDBContext`, and add `IEntityTypeConfiguration<T>` in `RadiBoilerplate.Persistence/Configurations/`.
4. **Application Slice:** Create `RadiBoilerplate.Application/Features/<Feature>/<Verb><Entity>Handler.cs` containing:
   - `<Verb><Entity>Request` (with `IDistributedLockRequest` / `IIdempotentRequest` / `ITransactionalRequest` as needed)
   - `<Verb><Entity>Response` (if needed)
   - `<Verb><Entity>RequestValidator` (`AbstractValidator<TRequest>`)
   - `<Verb><Entity>Handler` (`ResponseHandler, IRequestHandler<...>`)
5. **Controller:** Add thin action in `RadiBoilerplate.Api/Controllers/<Feature>Controller.cs`:
   ```csharp
   [HttpPost]
   public async Task<IActionResult> Create(CreateThingRequest request, CancellationToken ct) =>
       NewResult(await Mediator.Send(request, ct));
   ```
6. **Backend Tests:** Add unit tests in `RadiBoilerplate.Tests/Unit/<Feature>/` and integration tests in `RadiBoilerplate.Tests/Integration/`. Run `dotnet build` (0 warnings/errors) and `dotnet test`.
7. **Mobile Service & UI:** Add service call in `mobile/lib/services/`, EN/AR keys in `mobile/lib/i18n/`, screen/component in `mobile/app/` (and `(admin)/` + `dashboard.tsx` if admin), and Jest test in `mobile/__tests__/`. Run `npx tsc --noEmit` and `npx jest`.
