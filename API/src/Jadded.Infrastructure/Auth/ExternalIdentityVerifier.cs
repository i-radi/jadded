using System.IdentityModel.Tokens.Jwt;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Tokens;
using Jadded.Application.Integrations;
using Jadded.Infrastructure.Http;

namespace Jadded.Infrastructure.Auth;

internal sealed class RefitDocumentRetriever(IServiceScopeFactory scopes) : IDocumentRetriever
{
    public async Task<string> GetDocumentAsync(string address, CancellationToken cancel)
    {
        await using var scope = scopes.CreateAsyncScope();
        var api = scope.ServiceProvider.GetRequiredService<IJwksRefitApi>();
        return await api.GetDocumentAsync(new Uri(address, UriKind.Absolute), cancel);
    }
}

internal sealed class JwksRetriever : IConfigurationRetriever<JsonWebKeySet>
{
    public async Task<JsonWebKeySet> GetConfigurationAsync(string address, IDocumentRetriever retriever, CancellationToken cancel)
    {
        var json = await retriever.GetDocumentAsync(address, cancel);
        return new JsonWebKeySet(json);
    }
}

internal sealed class ExternalIdentityVerifier(
    IServiceScopeFactory scopes,
    IOptions<OAuthOptions> options) : IExternalIdentityVerifier
{
    private const string GoogleJwksUrl = "https://www.googleapis.com/oauth2/v3/certs";
    private const string AppleJwksUrl = "https://appleid.apple.com/auth/keys";

    private readonly Dictionary<string, ConfigurationManager<JsonWebKeySet>> _managers = [];
    private readonly object _gate = new();

    public Task<ExternalIdentityClaims?> VerifyGoogleIdTokenAsync(string idToken, CancellationToken ct = default)
    {
        var audiences = options.Value.Google.ClientIds;
        if (audiences.Count == 0 || string.IsNullOrWhiteSpace(idToken))
        {
            return Task.FromResult<ExternalIdentityClaims?>(null);
        }

        return VerifyJwtAsync(
            "google",
            idToken,
            GoogleJwksUrl,
            ["https://accounts.google.com", "accounts.google.com"],
            audiences,
            ct);
    }

    public Task<ExternalIdentityClaims?> VerifyAppleIdTokenAsync(string idToken, CancellationToken ct = default)
    {
        var audiences = options.Value.Apple.ClientIds;
        if (audiences.Count == 0 || string.IsNullOrWhiteSpace(idToken))
        {
            return Task.FromResult<ExternalIdentityClaims?>(null);
        }

        return VerifyJwtAsync(
            "apple",
            idToken,
            AppleJwksUrl,
            ["https://appleid.apple.com"],
            audiences,
            ct);
    }

    private async Task<ExternalIdentityClaims?> VerifyJwtAsync(
        string provider,
        string idToken,
        string jwksUrl,
        IReadOnlyCollection<string> validIssuers,
        IReadOnlyCollection<string> validAudiences,
        CancellationToken ct)
    {
        var manager = GetManager(jwksUrl);
        var jwks = await manager.GetConfigurationAsync(ct);

        var parameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuers = validIssuers,
            ValidateAudience = true,
            ValidAudiences = validAudiences,
            ValidateIssuerSigningKey = true,
            IssuerSigningKeys = jwks.GetSigningKeys(),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(2),
        };

        var handler = new JwtSecurityTokenHandler { MapInboundClaims = false };
        try
        {
            var principal = handler.ValidateToken(idToken, parameters, out _);
            var sub = principal.FindFirst("sub")?.Value;
            if (string.IsNullOrWhiteSpace(sub))
            {
                return null;
            }

            var email = principal.FindFirst("email")?.Value;
            var verified = string.Equals(principal.FindFirst("email_verified")?.Value, "true", StringComparison.OrdinalIgnoreCase);
            var name = principal.FindFirst("name")?.Value;
            var issuedAt = long.TryParse(principal.FindFirst("iat")?.Value, out var seconds)
                ? DateTimeOffset.FromUnixTimeSeconds(seconds)
                : (DateTimeOffset?)null;
            return new ExternalIdentityClaims(provider, sub, email, verified, name, issuedAt, principal.FindFirst("aud")?.Value);
        }
        catch (SecurityTokenInvalidSignatureException)
        {
            manager.RequestRefresh();
            return null;
        }
        catch (SecurityTokenException)
        {
            return null;
        }
    }

    private ConfigurationManager<JsonWebKeySet> GetManager(string jwksUrl)
    {
        lock (_gate)
        {
            if (!_managers.TryGetValue(jwksUrl, out var manager))
            {
                manager = new ConfigurationManager<JsonWebKeySet>(jwksUrl, new JwksRetriever(), new RefitDocumentRetriever(scopes));
                _managers[jwksUrl] = manager;
            }

            return manager;
        }
    }
}
