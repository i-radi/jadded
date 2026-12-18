using System.Text.RegularExpressions;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public sealed record AuthUserDto(
    Guid Id,
    string FullName,
    string Email,
    string Role,
    IReadOnlyList<string> Roles,
    string? PhoneNumber,
    bool IsPhoneVerified,
    bool IsEmailVerified,
    bool RequiresProfileCompletion,
    string AccountType,
    string? ShowroomName,
    bool IsVerifiedMerchant);

public sealed record AuthResponse(
    string AccessToken,
    string RefreshToken,
    long ExpiresAt,
    int ExpiresIn,
    AuthUserDto User);

public sealed record RegisterResponse(
    bool RequiresEmailVerification,
    string Email,
    int ExpiresInSeconds,
    int ResendCooldownSeconds);

public sealed record ResendEmailOtpResponse(
    bool Sent,
    int CooldownSeconds);

public sealed record SocialAuthResponse(
    string AccessToken,
    string RefreshToken,
    long ExpiresAt,
    int ExpiresIn,
    AuthUserDto User,
    bool RequiresProfileCompletion,
    bool IsNewUser);

internal static partial class EgyptianPhoneHelper
{
    [GeneratedRegex(@"^(\+20|0)?1[0125]\d{8}$", RegexOptions.CultureInvariant)]
    private static partial Regex EgyptianMobileRegex();

    public static bool IsValid(string? phone) =>
        !string.IsNullOrWhiteSpace(phone) && EgyptianMobileRegex().IsMatch(phone.Trim());

    public static string Normalize(string phone)
    {
        var trimmed = phone.Trim();
        if (trimmed.StartsWith("+20", StringComparison.Ordinal))
        {
            return trimmed;
        }

        if (trimmed.StartsWith('0'))
        {
            return string.Concat("+20", trimmed.AsSpan(1));
        }

        return string.Concat("+20", trimmed);
    }
}

internal static class AuthMapper
{
    public static AuthUserDto ToDto(User user) =>
        new(
            user.Id,
            user.FullName,
            user.Email,
            user.Role,
            [user.Role],
            user.PhoneNumber,
            user.IsPhoneVerified,
            user.IsEmailVerified,
            string.IsNullOrWhiteSpace(user.PhoneNumber),
            user.AccountType,
            user.ShowroomName,
            user.IsVerifiedMerchant);

    public static AuthResponse ToResponse(User user, TokenPairResult tokens) =>
        new(
            tokens.AccessToken,
            tokens.RefreshToken,
            tokens.ExpiresAt,
            tokens.ExpiresIn,
            ToDto(user));
}
