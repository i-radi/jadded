using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Users;

namespace RadiBoilerplate.Application.Features.Auth;

public sealed record AuthUserDto(
    Guid Id,
    string FullName,
    string Email,
    string Role,
    IReadOnlyList<string> Roles);

public sealed record AuthResponse(
    string AccessToken,
    string RefreshToken,
    long ExpiresAt,
    int ExpiresIn,
    AuthUserDto User);

internal static class AuthMapper
{
    public static AuthUserDto ToDto(User user) =>
        new(user.Id, user.FullName, user.Email, user.Role, [user.Role]);

    public static AuthResponse ToResponse(User user, TokenPairResult tokens) =>
        new(
            tokens.AccessToken,
            tokens.RefreshToken,
            tokens.ExpiresAt,
            tokens.ExpiresIn,
            ToDto(user));
}
