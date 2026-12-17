# Rules & Engineering Standards

These rules are non-negotiable across the entire codebase and are enforced by code review and automated Architecture Guardrail tests in `RadiBoilerplate.Tests`.

---

## 1. Core Architectural Mandates
1. **Zero Assumptions Without Confirmation:** When requirements and documentation are silent or ambiguous on business rules, edge cases, limits, or permissions, stop and confirm with the user before implementing.
2. **Handlers + `IApplicationDBContext` Only:** Never introduce a Repository pattern or generic `IRepository<T>` layer. Inject `IApplicationDBContext` directly into handlers.
3. **Hangfire Only for Jobs:** Never create new `IHostedService`, `BackgroundService`, or `PeriodicTimer` loops. Register recurring jobs in `HangfireJobScheduler` and wrap execution in `DistributedJobRunner.RunRecurringAsync`.
4. **Refit Only for External HTTP:** Never use raw `HttpClient`, `IHttpClientFactory`, or `AddHttpClient` directly for third-party APIs. Define `I<Name>RefitApi` in `RadiBoilerplate.Infrastructure/Http/` and chain `.AddExternalHttpDefaults()`.
5. **FluentValidation Only for Input Checks:** All null/empty, length, range, format, and date-order checks belong strictly in `AbstractValidator<TRequest>`. Never throw `ValidationException` or return `BadRequest` inside `Handle(...)` for input validation.

---

## 2. Backend Conventions (`.NET 10`, `api/`)
- **One Slice Per File:** `RadiBoilerplate.Application/Features/<Feature>/<Verb><Entity>Handler.cs` holds:
  1. `<Verb><Entity>Request`
  2. `<Name>Response` (optional DTO)
  3. `<Verb><Entity>RequestValidator`
  4. `<Verb><Entity>Handler`
- **Naming:**
  - **No `Query` or `Command` suffixes.** Use `<Verb><Entity>Request` / `<Verb><Entity>Handler`.
  - Allowed verbs: `Get`, `List`, `Create`, `Update`, `Delete`, `Approve`, `Reject`, `Suspend`, `Reactivate`, `Confirm`, `Send`, `Verify`, `Validate`, `Refresh`, `Login`, `SignIn`, `Logout`, `Change`.
  - No `Dto` suffix on feature responses (shared pagination DTOs exempt), no `Dtos/` folders.
- **Thin Controllers (`RadiBoilerplate.Api/Controllers/`):**
  - Inherit `AppControllerBase`. Actions only do: `return NewResult(await Mediator.Send(request, ct));`.
  - Zero EF queries, zero business logic, and **zero Request/Response/Enum types declared inside `RadiBoilerplate.Api`**.
  - Dev/debug-only endpoints must have `[DisableProduction]`.
- **Service Extraction Rule:**
  - Used by >1 handler -> keep as a service in `Application`.
  - Used by 1 handler -> inline into that handler (except cross-cutting infra like email, SMS, storage, payments, current user, token issuance).
- **Persistence & Npgsql Safety:**
  - Reads always use `.AsNoTracking()` and pass `CancellationToken`.
  - **No in-memory stores:** Never store domain or workflow state in static `ConcurrentDictionary` or in-memory collections. Persist in PostgreSQL (`workflow_resources`, `operation_locks`, `idempotency_records`, or a dedicated table).
  - **Npgsql translation:** Never use `string.Equals(..., StringComparison...)` or `ToLowerInvariant()` on EF columns. Use `column.ToLower() == param.ToLowerInvariant()` (with `#pragma warning disable CA1304, CA1311, CA1862` if needed).
- **Constructors & Errors:**
  - All DI dependencies are explicit; **never use `= null` optional constructor parameters**.
  - Never hardcode user-facing localized text in handlers/controllers; return semantic `ApiErrorCodes` via `ResponseHandler`.
  - Never swallow exceptions (`catch { }`, `catch { return null; }`).
- **Build Gate:** 0 warnings, 0 errors (`TreatWarningsAsErrors=true` in `Directory.Build.props`). Never run `dotnet build` and `dotnet test` in parallel.

---

## 3. Database Rules (`db/`)
- Baseline (`db/baseline/baseline.sql` + `seed.sql`) builds an empty DB; all schema changes go into sequential `db/migrations/<NNNN>_<name>.sql` (`highest + 1`). Never edit baseline for existing DBs.
- **Soft-Delete Partial Unique Indexes:** Every unique index on an `ISoftDeletableEntity` must include `.HasFilter("is_deleted = false")` in EF Core and `WHERE is_deleted = false` in SQL.
- Check all `CHECK` constraints, `UNIQUE` constraints, and dependent views before altering columns or statuses.

---

## 4. Mobile & Web Rules (`mobile/`, Expo v54)
- **Strict TypeScript:** `npx tsc --noEmit` must pass with 0 errors.
- **Submit Gating:** Primary action buttons remain disabled until all field validations pass.
- **Layout Stability:** Reserve fixed heights for validation/error messages so layouts never jump. Wrap forms in `KeyboardSafeView` / `ScrollView` with safe-area insets.
- **Stacked Inputs:** Vertical `TextInput`s inside a column card must use `minHeight: 40` and **never `flex: 1`**.
- **Native RTL Only:** Rely solely on `I18nManager.isRTL` (`rtlText`, `rtlFlipIcon`). **Never** write `flexDirection: 'row-reverse'`.
- **Bilingual EN/AR:** Every key must exist in both `en.ts` and `ar.ts` with 0 missing translations (`npx jest translations.test.ts`).
- **Full-Stack Delivery:** Every user/admin endpoint must be wired to a service and a live route (admin features get a screen in `mobile/app/(admin)/` and a tile in `mobile/app/(admin)/dashboard.tsx`).

---

## 5. Git, PR & Production Approval Rules
- **Branches:** `Production` (default), `Staging`, `QA`, `main`. **There is NO `dev` branch.**
- **PR-only:** Direct commits to `QA`, `Staging`, and `Production` are blocked; branch from an up-to-date base branch (`feat/<name>`, `chore/<name>`, or `fix/<name>`) and open a Pull Request.
- **Strict Manual Approval on `Production`:**
  - `.github/CODEOWNERS` assigns ownership of all files (`*`) to `@i-radi`.
  - AI agents MUST NEVER approve (`gh pr review --approve`), merge (`gh pr merge`, with or without `--admin`), or push directly to `Production`.
  - After opening a PR targeting `Production` and confirming all CI checks (`API (.NET 10 Build & Test)`, `Web (Typecheck, Lint, Test, Build)`, `Mobile (Typecheck & Jest)`) are green, agents MUST stop and deliver the PR URL to `@i-radi` for manual approval and merge on GitHub.
  - Deploy workflows (`deploy-api.yml`, `deploy-frontend.yml`, `deploy-mobile-eas.yml`) require manual approval by `@i-radi` in the GitHub `production` Environment before executing.
- Name test files and classes after the **feature or component** (e.g., `ItemsHandlerTests.cs`, `data-table-and-pagination.test.tsx`), never after sprints or batches.
