---
name: dotnet-ai-openrouter
description: Integrate OpenRouter AI (text & vision/PDF), Google/Apple OAuth JWKS verification, and Frankfurter FX rates in RadiBoilerplate API/.
---

# AI Gateway, OAuth JWKS & FX Rates (`API/`)

## 1. OpenRouter AI (`IAiClient`)
- Implemented by `OpenRouterClient` via `IOpenRouterRefitApi` (header `X-Title: RadiBoilerplate`).
- Supports `ChatAsync` (with optional web-search plugin) and `ChatWithFilesAsync` (images & PDFs).
- Protect endpoints exposing AI calls with `[EnableRateLimiting(RateLimitingSetup.AiPolicy)]`.

## 2. Social OAuth (`IExternalIdentityVerifier`)
- Verifies Google and Apple ID tokens server-side against live JWKS endpoints using `DynamicOriginHandler` and automatic key-rotation refresh.

## 3. Exchange Rates (`IExchangeRateProvider`)
- `FrankfurterExchangeRateProvider` queries Frankfurter v2 (`/v2/rates?base=USD&quotes=SAR,EGP`).
