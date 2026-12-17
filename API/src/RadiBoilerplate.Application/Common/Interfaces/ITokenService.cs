using RadiBoilerplate.Domain.Users;

namespace RadiBoilerplate.Application.Common.Interfaces;

public sealed record TokenPairResult(
    string AccessToken,
    string RefreshToken,
    string RefreshTokenHash,
    long ExpiresAt,
    int ExpiresIn,
    DateTime RefreshExpiresAt);

public interface ITokenService
{
    TokenPairResult GenerateTokenPair(User user, Guid sessionId);
    string HashRefreshToken(string refreshToken);
}
