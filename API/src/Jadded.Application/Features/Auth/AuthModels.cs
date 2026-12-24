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
    bool IsVerifiedMerchant,
    string? AvatarUrl,
    bool HasPassword,
    string PreferredLanguage);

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

public sealed record ForgotPasswordResponse(
    bool Sent,
    int CooldownSeconds);

public sealed record ResetPasswordResponse(
    bool Reset);

public sealed record SocialAuthResponse(
    string AccessToken,
    string RefreshToken,
    long ExpiresAt,
    int ExpiresIn,
    AuthUserDto User,
    bool RequiresProfileCompletion,
    bool IsNewUser);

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
            user.IsVerifiedMerchant,
            user.AvatarUrl,
            !string.IsNullOrWhiteSpace(user.PasswordHash),
            user.PreferredLanguage);

    public static AuthResponse ToResponse(User user, TokenPairResult tokens) =>
        new(
            tokens.AccessToken,
            tokens.RefreshToken,
            tokens.ExpiresAt,
            tokens.ExpiresIn,
            ToDto(user));
}
