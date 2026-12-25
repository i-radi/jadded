using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Jadded.Application.Integrations;
using Jadded.Infrastructure.Http;

namespace Jadded.Infrastructure.Auth;

internal sealed partial class AppleTokenRevoker(
    IServiceScopeFactory scopes,
    IOptions<OAuthOptions> options,
    TimeProvider timeProvider,
    ILogger<AppleTokenRevoker> logger) : IAppleTokenRevoker
{
    private const string Audience = "https://appleid.apple.com";
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(10);

    public async Task RevokeAsync(string authorizationCode, string? clientId, CancellationToken ct = default)
    {
        var apple = options.Value.Apple;
        clientId ??= apple.ClientIds.Count > 0 ? apple.ClientIds[0] : null;
        if (string.IsNullOrWhiteSpace(apple.TeamId)
            || string.IsNullOrWhiteSpace(apple.KeyId)
            || string.IsNullOrWhiteSpace(apple.PrivateKey)
            || string.IsNullOrWhiteSpace(clientId))
        {
            LogNotConfigured(logger);
            return;
        }

        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(Timeout);
            await using var scope = scopes.CreateAsyncScope();
            var api = scope.ServiceProvider.GetRequiredService<IAppleAuthRefitApi>();
            var secret = CreateClientSecret(apple, clientId);

            using var exchange = await api.ExchangeAsync(
                new Dictionary<string, string>
                {
                    ["client_id"] = clientId,
                    ["client_secret"] = secret,
                    ["code"] = authorizationCode,
                    ["grant_type"] = "authorization_code",
                },
                timeout.Token);

            var (token, hint) = exchange.Content switch
            {
                { RefreshToken: { Length: > 0 } refresh } => (refresh, "refresh_token"),
                { AccessToken: { Length: > 0 } access } => (access, "access_token"),
                _ => (null, null),
            };
            if (token is null)
            {
                LogRefused(logger, "token exchange", (int)exchange.StatusCode);
                return;
            }

            using var revoked = await api.RevokeAsync(
                new Dictionary<string, string>
                {
                    ["client_id"] = clientId,
                    ["client_secret"] = secret,
                    ["token"] = token,
                    ["token_type_hint"] = hint!,
                },
                timeout.Token);
            if (!revoked.IsSuccessStatusCode)
            {
                LogRefused(logger, "revocation", (int)revoked.StatusCode);
            }
        }
        catch (Exception ex)
        {
            LogFailed(logger, ex);
        }
    }

    /// <summary>The short-lived ES256 token Apple accepts as a client secret.</summary>
    private string CreateClientSecret(AppleOAuthOptions apple, string clientId)
    {
        using var key = ECDsa.Create();
        key.ImportFromPem(apple.PrivateKey.Replace("\\n", "\n", StringComparison.Ordinal));

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var credentials = new SigningCredentials(new ECDsaSecurityKey(key) { KeyId = apple.KeyId }, SecurityAlgorithms.EcdsaSha256)
        {
            // The key is disposed with this method, so its signature provider must not be cached.
            CryptoProviderFactory = new CryptoProviderFactory { CacheSignatureProviders = false },
        };
        var token = new JwtSecurityToken(
            issuer: apple.TeamId,
            audience: Audience,
            claims: [new Claim("sub", clientId), new Claim("iat", EpochTime.GetIntDate(now).ToString(System.Globalization.CultureInfo.InvariantCulture), ClaimValueTypes.Integer64)],
            expires: now.AddMinutes(5),
            signingCredentials: credentials);
        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Apple token revocation skipped: OAuth:Apple TeamId, KeyId, PrivateKey and ClientIds are not all configured.")]
    private static partial void LogNotConfigured(ILogger logger);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Apple refused the {Step} while deleting an account (status {StatusCode}).")]
    private static partial void LogRefused(ILogger logger, string step, int statusCode);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Apple token revocation failed while deleting an account.")]
    private static partial void LogFailed(ILogger logger, Exception ex);
}
