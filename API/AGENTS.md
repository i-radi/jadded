# Backend Architecture & Rules (`API/`)

Stack: **.NET 10** · **MediatR** · **FluentValidation** · **EF Core + Npgsql (PostgreSQL / Neon)** · **xUnit**.

## Mandatory Rules (Enforced by `ArchitectureGuardrailTests` & `TreatWarningsAsErrors`)
1. **Layering:** `Domain` has zero outward dependencies; `Application` never references `Persistence`, `Infrastructure`, or `Api`.
2. **Handler Naming:** One slice per file `<Verb><Entity>Handler.cs`. **Never** use `QueryHandler` or `CommandHandler` suffixes.
3. **Controllers:** Inherit `AppControllerBase`, return `NewResult(await Mediator.Send(...))`. **Never** declare DTOs or enums in `RadiBoilerplate.Api.Controllers`.
4. **Constructors:** **Never** add `= null` optional interface parameters in `Application`, `Persistence`, or `Infrastructure`.
5. **Response Envelope:** `{ success: true, data }` or `{ success: false, error: { code, message, details, fieldCodes } }`.
6. **Build & Test:** Always run `dotnet build API/RadiBoilerplate.slnx` and `dotnet test API/RadiBoilerplate.slnx --no-build` sequentially (never in parallel).
