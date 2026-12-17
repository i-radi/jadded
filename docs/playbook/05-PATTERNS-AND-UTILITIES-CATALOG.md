# Patterns & Utilities Catalog

Quick reference for all reusable classes, extension methods, hooks, and UI components included in `starter-template/`.

---

## 1. Backend Patterns (`api/src/`)

### A. Keyset Cursor Pagination (`RadiBoilerplate.Application/Common/KeysetCursor.cs`)
Preferred for infinite-scroll feeds and large tables. Emits `X-Next-Cursor` HTTP response header.
```csharp
public sealed record ListItemsRequest(
    string? Search,
    int? Limit,
    string? Cursor) : IRequest<Response<List<ItemSummary>>>, IKeysetPagedRequest;

public sealed class ListItemsRequestValidator : AbstractValidator<ListItemsRequest>
{
    public ListItemsRequestValidator()
    {
        this.AddDateTimePagingRules(); // Validates Limit (1..200), Cursor format, and Limit-required-with-Cursor
    }
}
```
In `Handle(...)`:
- Fetch `limit + 1` rows ordered by `(CreatedAt DESC, Id DESC)`.
- Call `KeysetCursor.ApplyNextCursor(items, limit, headerAccessor, x => KeysetCursor.Encode(x.CreatedAt, x.Id));`.

### B. Offset Pagination (`RadiBoilerplate.Application/Common/PagedResult.cs`)
Used for admin/reporting screens that need total counts (`Page`, `PageSize`, `Total`).
- Implement `IPagedRequest` (`int Page`, `int PageSize`) and call `this.AddOffsetPagingRules();` in the validator.
- Return `PagedResult<T>(Items, Page, PageSize, Total)`.

### C. Response Envelope (`ResponseHandler` & `Response<T>`)
All handlers inherit `ResponseHandler` and return:
- `Success(data)` (200), `Created(data)` (201), `NoContent()` (204)
- `BadRequest<T>(code, message)` (400), `Unauthorized<T>(code, message)` (401), `Forbidden<T>(code, message)` (403)
- `NotFound<T>(code, message)` (404), `Conflict<T>(code, message)` (409), `UnprocessableEntity<T>(code, message)` (422)

### D. Extension Methods Included
| Extension Class | Purpose |
|---|---|
| `KeysetPagingValidatorExtensions` | `AddDateTimePagingRules()` / `AddDateOnlyPagingRules()` |
| `OffsetPagingValidatorExtensions` | `AddOffsetPagingRules(maxPageSize)` |
| `ValidationRules` | Reusable FluentValidation rules (`ValidGuid`, `RequiredText`, `OptionalText`, `ValidCode`) |
| `SoftDeleteExtensions` | `MarkDeleted(actorId, now)` and `Restore()` on `ISoftDeletableEntity` |
| `ConcurrencyTokenExtensions` | `UsePostgresXminConcurrencyToken()` for optimistic concurrency via PostgreSQL `xmin` |
| `DbContextAccessExtensions` | `EnsureSingleAttemptTransactionAsync` and raw SQL helpers |
| `ExternalHttpResilienceExtensions` | `.AddExternalHttpDefaults(logBodies, enableRetries)` for Refit clients |
| `EnumText` | Consistent snake_case conversion matching PostgreSQL `CHECK` constraints |
| `DatabaseErrors` | `IsUniqueViolation()` (`23505`) and `IsForeignKeyViolation()` (`23503`) |

### E. Architecture Guardrail Tests (`RadiBoilerplate.Tests/Unit/Architecture/`)
Automatically fail the build/test suite if someone breaks a rule:
- `ProjectArchitectureTests`: Enforces clean dependency direction (`Domain` has no infra deps; `Application` never references `Persistence`/`Infrastructure`/`Api`).
- `VerticalSliceLayoutTests`: Enforces 1 handler per file, `<Verb><Entity>Handler.cs`, no `Query`/`Command` suffixes.
- `ClockUsageTests`: Bans `DateTime.UtcNow` / `DateTimeOffset.UtcNow` inside `Domain`.
- `DependencyInjectionContractTests`: Bans `= null` optional constructor parameters.
- `ValidatorCoverageTests` & `InputChecksOutsideValidatorsTests`: Ensures every input request has a validator and handlers don't do manual input checks.
- `ControllerRequestImmutabilityTests` & `ControllerResultTests`: Ensures controllers stay thin and declare no DTOs.

---

## 2. Mobile & Web Patterns (`mobile/`)

### A. HTTP Client (`mobile/lib/api/http.ts`)
- `apiFetch<T>(path, options)` -> safe `{ success, data } | { success: false, error }` envelope.
- `callApi<T>(path, options)` -> unwraps `data` or throws `ApiRequestError`.
- Built-in single-flight JWT refresh on expiry/401 and `onHeaders` hook for `X-Next-Cursor`.

### B. Keyset Pagination Hook (`mobile/hooks/useKeysetPagination.ts`)
```tsx
const { items, loading, loadingMore, hasMore, error, refresh, loadMore } = useKeysetPagination({
  fetchPage: (cursor, limit) => listItems({ cursor, limit }),
  limit: 20,
});
```

### C. `DataQueue<T>` (`mobile/components/data/DataQueue.tsx`)
Card-based operational list for mobile & admin queues:
- Pull-to-refresh (`RefreshControl`), filter header slot, loading/empty/error states.
- Action buttons per row with optional `needsReason` modal prompt and `when(row)` visibility predicate.
- Built-in `hasMore` / `onLoadMore` pagination support.

### D. `DataTable<T>` (`mobile/components/data/DataTable.tsx`)
Responsive tabular component for admin/web views:
- Typed `Column<T>[]` (`key`, `title`, `width`/`flex`, `sortable`, `align`, `render`).
- Interactive column sorting (`sortBy`, `sortDirection`, `onSortChange`).
- Horizontal scroll container for narrow mobile screens.
- Supports both **Keyset (`Load More`)** and **Offset (`Prev / Page X of Y / Next`)** pagination footers.

### E. EN/AR Native RTL (`mobile/lib/i18n/rtl-style.ts`)
- `rtlText(isRTL)` -> aligns text naturally without hardcoding `left`/`right`.
- `rtlFlipIcon(isRTL)` -> flips directional icons (`scaleX: -1`) in Arabic.
- `app-wide-i18n-rtl.test.ts` -> automated Jest guard banning `flexDirection: 'row-reverse'`.

---

## 3. Enterprise Backend Utilities & Integrations (`API/`)

| Capability | Interface | Implementations | Config Section |
|---|---|---|---|
| **Dual Email** | `IEmailSender`, `ITeamNotifier` | `SmtpEmailSender`, `ResendEmailSender`, `LoggingEmailSender`, `NoOpEmailSender` | `Email` |
| **Cloud Storage** | `IFileStorage`, `IPendingUploads` | `R2FileStorage` (Cloudflare R2 primary), `LocalFileStorage`, `S3FileStorage` (standby) | `FileStorage` |
| **Excel Import/Export** | `IExcelExporter`, `IExcelImporter` | `ClosedXmlExcelService` | — |
| **Arabic RTL PDF** | `IPdfDocumentRenderer` | `QuestPdfDocumentRenderer` + `EmbeddedArabicFonts` (`NotoSansArabic`) | — |
| **Payments & Payouts** | `IPaymentProviderResolver`, `IPayoutProviderResolver` | `PaymobPaymentProviderAdapter` (EG/KSA), `KashierPaymentProviderAdapter`, `MoyasarPaymentProviderAdapter`, `StubPaymentProviderAdapter` | `PaymentProviders` + `TestTools` |
| **SMS OTP** | `ISmsVerifier` | `SwitchingSmsVerifier`, `TwilioVerifySmsVerifier`, `StaticSmsVerifier` | `Sms` + `app_settings` |
| **Expo Push & WhatsApp** | `IPushSender`, `IWhatsappGateway` | `ExpoPushSender`, `MetaWhatsappGateway` | `Push`, `Whatsapp` |
| **Social OAuth (JWKS)** | `IExternalIdentityVerifier` | `ExternalIdentityVerifier` (Google & Apple) | `OAuth` |
| **AI & Exchange Rates** | `IAiClient`, `IExchangeRateProvider` | `OpenRouterClient`, `FrankfurterExchangeRateProvider` | `Ai`, `ExchangeRates` |
| **Security & Hardening** | `IAccessTokenStateCheck`, `IAppSettingsStore`, `IHealthRecorder` | `RateLimitingSetup`, `TokenResponseCompression`, `AllowedHostsMiddleware`, `DatabaseLoggerProvider` | `RateLimit`, `AllowedHosts` |

