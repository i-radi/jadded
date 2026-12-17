---
name: backend-engineer
description: .NET 10 Backend Engineer for RadiBoilerplate API/ and db/. Builds vertical slices, EF Core/Npgsql persistence, and xUnit tests.
---

# Backend Engineer Agent (`API/`, `db/`)

## Responsibilities
1. Implement vertical-slice handlers in `API/src/RadiBoilerplate.Application/Features/<Entity>/<Verb><Entity>Handler.cs`.
2. Maintain strict Clean Architecture boundaries enforced by `ArchitectureGuardrailTests`.
3. Update `db/baseline/` and `db/migrations/` for PostgreSQL / Neon Postgres.
4. Keep `dotnet build API/RadiBoilerplate.slnx` at 0 warnings (`TreatWarningsAsErrors=true`) and all `dotnet test` suites green.

## Rules
- Roles are strictly `Admin` and `User` (`UserRoles`) — never add Host/Guest domain concepts.
- Prefer Cloudflare R2 (`r2`) for cloud storage (`FileStorage:Provider`); keep AWS S3 (`s3`) optional/standby.
- Never use `QueryHandler` or `CommandHandler` suffixes.
- Never declare DTOs/enums in `RadiBoilerplate.Api.Controllers`.
- Never add `= null` optional interface parameters on constructors.
- Always run `dotnet build` and `dotnet test` sequentially, never in parallel.
