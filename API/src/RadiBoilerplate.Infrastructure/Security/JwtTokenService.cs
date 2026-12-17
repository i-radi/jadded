using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Users;

namespace RadiBoilerplate.Infrastructure.Security;

internal sealed class JwtTokenService(
    IOptions<AuthOptions> options,
    TimeProvider timeProvider) : ITokenService
{
    private static readonly string HeaderSegment =
        Base64Url.EncodeToString("""{"alg":"HS256","typ":"JWT"}"""u8);

    public TokenPairResult GenerateTokenPair(User user, Guid sessionId)
    {
        var auth = options.Value;
        var now = timeProvider.GetUtcNow();
        var accessMinutes = Math.Max(1, auth.AccessTokenMinutes);
        var refreshDays = Math.Max(1, auth.RefreshTokenDays);

        var accessExpires = now.AddMinutes(accessMinutes);
        var refreshExpires = now.AddDays(refreshDays);

        var iat = now.ToUnixTimeSeconds();
        var exp = accessExpires.ToUnixTimeSeconds();

        var payloadJson = JsonSerializer.SerializeToUtf8Bytes(new
        {
            sub = user.Id.ToString("D"),
            email = user.Email,
            name = user.FullName,
            role = user.Role,
            sid = sessionId.ToString("D"),
            jti = Guid.NewGuid().ToString("D"),
            iss = auth.Issuer,
            aud = auth.Audience,
            iat,
            nbf = iat,
            exp,
        });

        var payloadSegment = Base64Url.EncodeToString(payloadJson);
        var signingInput = $"{HeaderSegment}.{payloadSegment}";
        var keyBytes = Encoding.UTF8.GetBytes(auth.SigningKey);
        var signatureBytes = HMACSHA256.HashData(keyBytes, Encoding.UTF8.GetBytes(signingInput));
        var signatureSegment = Base64Url.EncodeToString(signatureBytes);

        var accessToken = $"{signingInput}.{signatureSegment}";

        Span<byte> randomBytes = stackalloc byte[64];
        RandomNumberGenerator.Fill(randomBytes);
        var refreshToken = Base64Url.EncodeToString(randomBytes);
        var refreshTokenHash = HashRefreshToken(refreshToken);

        return new TokenPairResult(
            accessToken,
            refreshToken,
            refreshTokenHash,
            accessExpires.ToUnixTimeMilliseconds(),
            accessMinutes * 60,
            refreshExpires.UtcDateTime);
    }

    public string HashRefreshToken(string refreshToken)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(refreshToken));
        return Convert.ToHexStringLower(hash);
    }
}
