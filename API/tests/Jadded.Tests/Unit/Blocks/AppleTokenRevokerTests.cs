using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Security.Cryptography;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Refit;
using Jadded.Application.Integrations;
using Jadded.Infrastructure.Auth;
using Jadded.Infrastructure.Http;

namespace Jadded.Tests.Unit.Blocks;

public sealed class AppleTokenRevokerTests
{
    [Fact]
    public async Task Unconfigured_DoesNotCallApple()
    {
        var api = new FakeAppleApi();

        await Revoker(api, new AppleOAuthOptions { ClientIds = ["com.jadded.app"] }).RevokeAsync("code", null);

        Assert.Empty(api.Forms);
    }

    [Fact]
    public async Task Configured_ExchangesTheCode_ThenRevokesTheRefreshToken()
    {
        using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var api = new FakeAppleApi();
        var options = new AppleOAuthOptions
        {
            ClientIds = ["com.jadded.web", "com.jadded.app"],
            TeamId = "TEAM123",
            KeyId = "KEY123",
            PrivateKey = key.ExportPkcs8PrivateKeyPem().Replace("\n", "\\n", StringComparison.Ordinal),
        };

        await Revoker(api, options).RevokeAsync("the-code", "com.jadded.app");

        Assert.Equal(2, api.Forms.Count);
        Assert.Equal("the-code", api.Forms[0]["code"]);
        Assert.Equal("authorization_code", api.Forms[0]["grant_type"]);
        Assert.Equal("refresh-1", api.Forms[1]["token"]);
        Assert.Equal("refresh_token", api.Forms[1]["token_type_hint"]);
        var secret = new JwtSecurityTokenHandler().ReadJwtToken(api.Forms[1]["client_secret"]);
        Assert.Equal(("TEAM123", "com.jadded.app", "ES256", "KEY123"), (secret.Issuer, secret.Subject, secret.Header.Alg, secret.Header.Kid));
        Assert.Equal("https://appleid.apple.com", Assert.Single(secret.Audiences));
    }

    [Fact]
    public async Task ABadKey_IsSwallowed()
    {
        var api = new FakeAppleApi();
        var options = new AppleOAuthOptions { ClientIds = ["a"], TeamId = "t", KeyId = "k", PrivateKey = "not a key" };

        await Revoker(api, options).RevokeAsync("code", null);

        Assert.Empty(api.Forms);
    }

    private static AppleTokenRevoker Revoker(FakeAppleApi api, AppleOAuthOptions apple) =>
        new(
            new ServiceCollection().AddSingleton<IAppleAuthRefitApi>(api).BuildServiceProvider().GetRequiredService<IServiceScopeFactory>(),
            Options.Create(new OAuthOptions { Apple = apple }),
            TimeProvider.System,
            NullLogger<AppleTokenRevoker>.Instance);

    private sealed class FakeAppleApi : IAppleAuthRefitApi
    {
        public List<Dictionary<string, string>> Forms { get; } = [];

        public Task<ApiResponse<AppleTokenResponse>> ExchangeAsync(Dictionary<string, string> form, CancellationToken ct = default)
        {
            Forms.Add(form);
            return Task.FromResult(new ApiResponse<AppleTokenResponse>(
                new HttpResponseMessage(HttpStatusCode.OK), new AppleTokenResponse("access-1", "refresh-1"), new RefitSettings()));
        }

        public Task<HttpResponseMessage> RevokeAsync(Dictionary<string, string> form, CancellationToken ct = default)
        {
            Forms.Add(form);
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK));
        }
    }
}
