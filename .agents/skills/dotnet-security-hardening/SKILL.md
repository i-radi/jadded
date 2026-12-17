---
name: dotnet-security-hardening
description: Enforce Admin/User roles, Rate Limiting, BREACH protection, AllowedHosts health exemption, token revocation checks, DatabaseLoggerProvider, and ValidateOnStart in RadiBoilerplate API/.
---

# API Security & Production Hardening (`API/`)

1. **Roles (`UserRoles`):** Strictly `Admin` and `User` (`users.role IN ('Admin', 'User')`). Never introduce Host/Guest role checks into the generic boilerplate.
2. **Rate Limiting (`RateLimitingSetup`):**
   - Partitions by `user:{sub}` when authenticated, else `ip:{RemoteIpAddress}`.
   - Policies: global (`PermitsPerMinute: 300`), `[EnableRateLimiting("auth")]` (`30/min`), `[EnableRateLimiting("ai")]` (`20/min`). Health endpoints are exempt.
3. **Token Revocation & Session Check (`IAccessTokenStateCheck`):**
   - `CachedAccessTokenStateCheck` (30s cache) checks `Users.IsActive` and `RefreshTokens.RevokedAt == null` on every JWT bearer request.
4. **BREACH Mitigation (`TokenResponseCompression`):** Disables HTTPS response compression on `/api/auth/*`.
5. **Password Hashing (`PasswordHasherService`):** BCrypt (work factor 12) + legacy PBKDF2 verification + `SpendTime()` dummy check in `LoginHandler` against timing enumeration.
6. **Observability (`LoggingSetup` + `DatabaseLoggerProvider`):** JSON console logs outside Dev; automatic persistence of `LogLevel.Error` into `public.error_logs`.
7. **Startup Validation (`StartupOptionsValidation`):** Rejects invalid `AuthOptions`, `SecretsOptions`, `TestTools:Enabled=true` in Production, and `Email:Provider=log` in Production.
