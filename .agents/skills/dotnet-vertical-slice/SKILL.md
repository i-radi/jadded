---
name: dotnet-vertical-slice
description: Create a new .NET 10 vertical slice handler, FluentValidation validator, EF Core config, and thin Controller endpoint in RadiBoilerplate API/.
---

# .NET 10 Vertical Slice Runbook (`API/`)

1. **Domain Entity (`API/src/RadiBoilerplate.Domain/<Entity>/<Entity>.cs`)**:
   - Inherit `BaseSoftDeleteAuditableEntity<Guid>`.
   - Add any machine-readable error codes to `ApiErrorCodes.cs`.
2. **Persistence**:
   - Add `DbSet<Entity>` to `IApplicationDBContext.cs` and `ApplicationDBContext.cs`.
   - Add `IEntityTypeConfiguration<Entity>` in `CoreConfigurations.cs` (`builder.ToTable("<table_name>", "public")`, snake_case columns).
   - Add table DDL to `db/baseline/baseline.sql` (or a new `db/migrations/XXXX_*.sql`).
3. **Application Slice (`API/src/RadiBoilerplate.Application/Features/<Entity>/<Verb><Entity>Handler.cs`)**:
   - **Never** use `QueryHandler` or `CommandHandler` suffixes.
   - Define `<Verb><Entity>Request` record implementing `IRequest<Response<T>>` (plus `IIdempotentRequest` / `ITransactionalRequest` when mutating).
   - Define `<Verb><Entity>RequestValidator : AbstractValidator<...>`.
   - Define `<Verb><Entity>Handler : ResponseHandler, IRequestHandler<...>`.
   - **Never** add `= null` optional interface parameters on constructors.
4. **Controller (`API/src/RadiBoilerplate.Api/Controllers/<Entity>Controller.cs`)**:
   - Inherit `AppControllerBase`, return `NewResult(await Mediator.Send(...))`.
   - **Never** declare DTOs or enums inside `RadiBoilerplate.Api.Controllers`.
5. **Verify**:
   - Run `dotnet build API/RadiBoilerplate.slnx` (0 warnings, 0 errors), then `dotnet test API/RadiBoilerplate.slnx --no-build` sequentially.
