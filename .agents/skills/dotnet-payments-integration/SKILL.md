---
name: dotnet-payments-integration
description: Use IPaymentProvider, IPayoutProvider, Paymob (EG/KSA), Kashier, Moyasar, and Stub adapters safely in RadiBoilerplate API/.
---

# Payment & Payout Integrations (`API/`)

## Architecture
- **Contracts (`API/src/RadiBoilerplate.Application/Payments/PaymentContracts.cs`):**
  - `IPaymentProvider`: `CreateCheckoutAsync`, `RefundAsync`, `VerifyWebhook`
  - `IPayoutProvider`: `SendPayoutAsync`
  - `IPaymentProviderResolver` / `IPayoutProviderResolver`: resolves by explicit provider code (`paymob_eg`, `kashier_eg`, `paymob_ksa`, `moyasar_ksa`, `stub`) or country (`eg`, `sa`).
- **Safety Rules:**
  1. Payment Refit clients (`IPaymobRefitApi`, `IKashierRefitApi`, `IMoyasarRefitApi`) are registered with `.AddExternalHttpDefaults(enableRetries: false, logBodies: false)` — **never retry non-idempotent charges automatically**.
  2. Always inspect `PaymentHttpOutcome.IsNoResponse(...)` and `OutcomeUnknown`: never report a timed-out charge/payout as failed or refused — mark as pending reconciliation.
  3. **Stub Guard:** `StubPaymentProviderAdapter` and `StubPayoutProviderAdapter` are strictly forbidden in `Production` (`TestTools:Enabled` must remain `false` in Production).
  4. **Webhook Security:** Always call `provider.VerifyWebhook(rawBody, headers, query)` before mutating orders or ledger records.
