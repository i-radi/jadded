using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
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
    string PreferredLanguage,
    IReadOnlyList<string> LinkedProviders,
    bool RequiresTermsAcceptance);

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
    /// <summary>Only ever built for the signed-in user themselves; it says how they can prove who they are.</summary>
    public static async Task<AuthUserDto> ToDtoAsync(IApplicationDBContext db, User user, CancellationToken cancellationToken)
    {
        var providers = await db.UserExternalLogins
            .AsNoTracking()
            .Where(x => x.UserId == user.Id)
            .Select(x => x.Provider)
            .Distinct()
            .OrderBy(x => x)
            .ToListAsync(cancellationToken);
        return ToDto(user, providers);
    }

    private static AuthUserDto ToDto(User user, IReadOnlyList<string> linkedProviders) =>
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
            user.PreferredLanguage,
            linkedProviders,
            user.TermsAcceptedVersion != LegalDocuments.CurrentVersion);

    public static async Task<AuthResponse> ToResponseAsync(
        IApplicationDBContext db, User user, TokenPairResult tokens, CancellationToken cancellationToken) =>
        new(
            tokens.AccessToken,
            tokens.RefreshToken,
            tokens.ExpiresAt,
            tokens.ExpiresIn,
            await ToDtoAsync(db, user, cancellationToken));
}
