# Backend Architecture & Rules (`API/`)

Stack: **.NET 10** · **MediatR** · **FluentValidation** · **EF Core + Npgsql (PostgreSQL / Neon)** · **xUnit**.

## Mandatory Rules (Enforced by `ArchitectureGuardrailTests` & `TreatWarningsAsErrors`)
1. **Layering:** `Domain` has zero outward dependencies; `Application` never references `Persistence`, `Infrastructure`, or `Api`.
2. **Handler Naming:** One slice per file `<Verb><Entity>Handler.cs`. **Never** use `QueryHandler` or `CommandHandler` suffixes.
3. **Controllers:** Inherit `AppControllerBase`, return `NewResult(await Mediator.Send(...))`. **Never** declare DTOs or enums in `RadiBoilerplate.Api.Controllers`.
4. **Constructors:** **Never** add `= null` optional interface parameters in `Application`, `Persistence`, or `Infrastructure`.
5. **Response Envelope:** `{ success: true, data }` or `{ success: false, error: { code, message, details, fieldCodes } }`.
6. **Build & Test:** Always run `dotnet build API/RadiBoilerplate.slnx` and `dotnet test API/RadiBoilerplate.slnx --no-build` sequentially (never in parallel).

## Roles & Enterprise Capabilities
- **Roles (`UserRoles`):** Strictly `Admin` and `User` (`users.role IN ('Admin', 'User')`) — no Host/Guest business concepts.
- **Security Hardening:** User/IP Rate Limiting (`RateLimitingSetup`), BREACH compression bypass on `/api/auth/*`, `AllowedHostsMiddleware`, `IAccessTokenStateCheck` revocation check, BCrypt + timing-safe `SpendTime()`, JSON Console logging, and `DatabaseLoggerProvider` -> `error_logs`.
- **Dual Email (`IEmailSender` & `ITeamNotifier`):** Switchable via `Email:Provider` (`smtp` | `resend` | `log` | `noop`).
- **Storage (`IFileStorage` & `IPendingUploads`):** Cloudflare R2 (`r2`, primary cloud default with `$0` egress), `local` (dev/tests), and AWS S3 (`s3`, optional standby).
- **Documents:** Excel export/import via ClosedXML (`IExcelExporter`, `IExcelImporter`) and Arabic RTL PDF rendering via QuestPDF + embedded `NotoSansArabic` (`IPdfDocumentRenderer`).
- **Integrations (Config-Gated):** Payments & Payouts (`Paymob`, `Kashier`, `Moyasar`, `Stub`), Twilio Verify SMS (`ISmsVerifier` + `app_settings` flag), Expo Push (`IPushSender`), Meta WhatsApp (`IWhatsappGateway`), Google/Apple OAuth (`IExternalIdentityVerifier`), OpenRouter AI (`IAiClient`), and Frankfurter FX (`IExchangeRateProvider`).

