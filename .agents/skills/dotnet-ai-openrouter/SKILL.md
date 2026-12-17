---
name: dotnet-ai-openrouter
description: Integrate OpenRouter AI (text & vision/PDF), Google/Apple OAuth JWKS verification, Frankfurter FX rates, and blueprint notes for ETA/ZATCA tax e-invoicing in RadiBoilerplate API/.
---

# AI Gateway, OAuth JWKS, FX & E-Invoicing Blueprint (`API/`)

## 1. OpenRouter AI (`IAiClient`)
- Implemented by `OpenRouterClient` via `IOpenRouterRefitApi` (header `X-Title: RadiBoilerplate`).
- Supports `ChatAsync` (with optional web-search plugin) and `ChatWithFilesAsync` (images & PDFs).
- Protect endpoints exposing AI calls with `[EnableRateLimiting(RateLimitingSetup.AiPolicy)]`.

## 2. Social OAuth (`IExternalIdentityVerifier`)
- Verifies Google and Apple ID tokens server-side against live JWKS endpoints using `DynamicOriginHandler` and automatic key-rotation refresh.

## 3. Exchange Rates (`IExchangeRateProvider`)
- `FrankfurterExchangeRateProvider` queries Frankfurter v2 (`/v2/rates?base=USD&quotes=SAR,EGP`).

## 4. Reference Blueprint — Egypt ETA & Saudi ZATCA E-Invoicing
If a future project built on `RadiBoilerplate` requires Egyptian ETA or Saudi ZATCA Phase-2 e-invoicing, implement `ITaxInvoiceProvider` in `Application` and Refit adapters in `Infrastructure/Tax/` using `ISecretProtector` for cryptographic private keys and Hangfire recurring jobs via `DistributedJobRunner.RunRecurringAsync` for submission & status polling.
