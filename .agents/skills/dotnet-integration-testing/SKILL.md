---
name: dotnet-integration-testing
description: Write xUnit unit and InMemory EF Core tests in API/tests/RadiBoilerplate.Tests/ following ArchitectureGuardrailTests.
---

# .NET Testing Guide (`API/tests/`)

1. **Unit / Handler Tests**:
   - Use `Microsoft.EntityFrameworkCore.InMemory` (`UseInMemoryDatabase($"<name>-{Guid.NewGuid():N}")`) and `FakeTimeProvider` from `Microsoft.Extensions.Time.Testing`.
   - Test happy path, duplicate/conflict (`409`), not found (`404`), unauthorized (`401`), and soft-delete behavior.
2. **Architecture Guardrails (`ArchitectureGuardrailTests.cs`)**:
   - Domain has zero dependencies on outer layers.
   - Application has zero dependencies on Persistence, Infrastructure, or Api.
   - Handlers end with `Handler` (never `QueryHandler` / `CommandHandler`).
   - Controllers namespace has no DTOs or enums.
   - Constructors in Application/Persistence/Infrastructure have no `= null` optional interface parameters.
3. **Execution Rule**:
   - Always run `dotnet build API/RadiBoilerplate.slnx` first, then `dotnet test API/RadiBoilerplate.slnx --no-build` sequentially.
