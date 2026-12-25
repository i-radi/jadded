using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Application.Integrations;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public sealed class SocialLoginService(
    IApplicationDBContext db,
    IExternalIdentityVerifier externalIdentityVerifier,
    ITokenService tokenService,
    IOptions<OAuthOptions> oauthOptions,
    IRequestHeaderAccessor headerAccessor,
    TimeProvider timeProvider)
{
    private readonly ResponseHandler _responses = new();

    public Task<Response<SocialAuthResponse>> LoginWithGoogleAsync(
        string idToken,
        SignupAttribution? attribution,
        string? acceptedTermsVersion,
        CancellationToken cancellationToken) =>
        LoginAsync(ExternalAuthProviders.Google, idToken, null, attribution, acceptedTermsVersion, cancellationToken);

    public Task<Response<SocialAuthResponse>> LoginWithAppleAsync(
        string idToken,
        string? fullName,
        SignupAttribution? attribution,
        string? acceptedTermsVersion,
        CancellationToken cancellationToken) =>
        LoginAsync(ExternalAuthProviders.Apple, idToken, fullName, attribution, acceptedTermsVersion, cancellationToken);

    private async Task<Response<SocialAuthResponse>> LoginAsync(
        string provider,
        string idToken,
        string? requestFullName,
        SignupAttribution? attribution,
        string? acceptedTermsVersion,
        CancellationToken cancellationToken)
    {
        var providerOptions = provider == ExternalAuthProviders.Google
            ? oauthOptions.Value.Google
            : oauthOptions.Value.Apple;

        if (providerOptions.ClientIds.Count == 0)
        {
            return _responses.ServiceUnavailable<SocialAuthResponse>(
                "External sign-in provider is not configured.",
                ApiErrorCodes.OauthProviderUnconfigured);
        }

        var claims = provider == ExternalAuthProviders.Google
            ? await externalIdentityVerifier.VerifyGoogleIdTokenAsync(idToken, cancellationToken)
            : await externalIdentityVerifier.VerifyAppleIdTokenAsync(idToken, cancellationToken);

        if (claims is null)
        {
            return _responses.Unauthorized<SocialAuthResponse>(
                "Invalid external identity token.",
                ApiErrorCodes.OauthTokenInvalid);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        var externalLogin = await db.UserExternalLogins
            .FirstOrDefaultAsync(x => x.Provider == provider && x.ProviderSubject == claims.Subject, cancellationToken);

        User user;
        bool isNewUser;

        if (externalLogin is not null)
        {
            var linkedUser = await db.Users
                .FirstOrDefaultAsync(x => x.Id == externalLogin.UserId, cancellationToken);

            if (linkedUser is null)
            {
                return _responses.Unauthorized<SocialAuthResponse>(
                    "Invalid external identity token.",
                    ApiErrorCodes.OauthTokenInvalid);
            }

            if (linkedUser.Role == UserRoles.Admin)
            {
                return _responses.Forbidden<SocialAuthResponse>(
                    "Social login is not allowed for admin accounts.",
                    ApiErrorCodes.SocialLoginNotAllowedForAdmin);
            }

            if (linkedUser.IsBanned)
            {
                return _responses.Forbidden<SocialAuthResponse>(
                    "This account has been banned.",
                    ApiErrorCodes.UserBanned);
            }

            if (!linkedUser.IsActive)
            {
                return _responses.Forbidden<SocialAuthResponse>(
                    "This account is inactive.",
                    ApiErrorCodes.AccountInactive);
            }

            if (!string.IsNullOrWhiteSpace(claims.Email))
            {
                var normalizedProviderEmail = claims.Email.Trim().ToLowerInvariant();
                if (!string.Equals(externalLogin.ProviderEmail, normalizedProviderEmail, StringComparison.Ordinal))
                {
                    externalLogin.ProviderEmail = normalizedProviderEmail;
                    externalLogin.UpdatedAt = now;
                }
            }

            user = linkedUser;
            isNewUser = false;
        }
        else
        {
            if (string.IsNullOrWhiteSpace(claims.Email) || !claims.EmailVerified)
            {
                return _responses.Forbidden<SocialAuthResponse>(
                    "A verified email address from the external provider is required.",
                    ApiErrorCodes.OauthEmailUnverified);
            }

            var normalizedEmail = claims.Email.Trim().ToLowerInvariant();

#pragma warning disable CA1304, CA1311, CA1862
            var existingUser = await db.Users
                .FirstOrDefaultAsync(x => x.Email.ToLower() == normalizedEmail, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

            if (existingUser is not null)
            {
                if (existingUser.Role == UserRoles.Admin)
                {
                    return _responses.Forbidden<SocialAuthResponse>(
                        "Social login is not allowed for admin accounts.",
                        ApiErrorCodes.SocialLoginNotAllowedForAdmin);
                }

                if (existingUser.IsBanned)
                {
                    return _responses.Forbidden<SocialAuthResponse>(
                        "This account has been banned.",
                        ApiErrorCodes.UserBanned);
                }

                if (!existingUser.IsActive)
                {
                    return _responses.Forbidden<SocialAuthResponse>(
                        "This account is inactive.",
                        ApiErrorCodes.AccountInactive);
                }

                if (!existingUser.IsEmailVerified)
                {
                    existingUser.IsEmailVerified = true;
                    existingUser.PasswordHash = string.Empty;
                    // Whoever registered the unverified account may have been a stranger.
                    existingUser.PhoneNumber = null;
                    existingUser.IsPhoneVerified = false;
                    existingUser.UpdatedAt = now;

                    var unconsumedOtps = await db.OtpCodes
                        .Where(x => x.UserId == existingUser.Id
                                    && x.Channel == OtpChannels.Email
                                    && x.Purpose == OtpPurposes.RegisterEmail
                                    && x.ConsumedAt == null)
                        .ToListAsync(cancellationToken);

                    foreach (var otp in unconsumedOtps)
                    {
                        otp.ConsumedAt = now;
                        otp.UpdatedAt = now;
                    }
                }

                db.UserExternalLogins.Add(new UserExternalLogin
                {
                    Id = Guid.NewGuid(),
                    UserId = existingUser.Id,
                    Provider = provider,
                    ProviderSubject = claims.Subject,
                    ProviderEmail = normalizedEmail,
                    CreatedAt = now,
                    UpdatedAt = now,
                });

                user = existingUser;
                isNewUser = false;
            }
            else
            {
                var fullName = ResolveFullName(requestFullName, claims.FullName, normalizedEmail);

                user = new User
                {
                    Id = Guid.NewGuid(),
                    FullName = fullName,
                    Email = normalizedEmail,
                    PasswordHash = string.Empty,
                    Role = UserRoles.User,
                    IsActive = true,
                    IsEmailVerified = true,
                    PhoneNumber = null,
                    IsPhoneVerified = false,
                    AccountType = UserAccountTypes.Individual,
                    ShowroomName = null,
                    IsVerifiedMerchant = false,
                    PreferredLanguage = UserLanguageLookup.FromAcceptLanguage(headerAccessor.GetHeader("Accept-Language")),
                    CreatedAt = now,
                    UpdatedAt = now,
                };

                attribution?.ApplyTo(user);
                db.Users.Add(user);
                db.UserExternalLogins.Add(new UserExternalLogin
                {
                    Id = Guid.NewGuid(),
                    UserId = user.Id,
                    Provider = provider,
                    ProviderSubject = claims.Subject,
                    ProviderEmail = normalizedEmail,
                    CreatedAt = now,
                    UpdatedAt = now,
                });

                isNewUser = true;
            }
        }

        // Sign-in is never refused over the terms: without the current version the client asks afterwards.
        if (acceptedTermsVersion == LegalDocuments.CurrentVersion && user.TermsAcceptedVersion != acceptedTermsVersion)
        {
            TermsAcceptance.Record(db, user, now);
        }

        var sessionId = Guid.NewGuid();
        var tokens = tokenService.GenerateTokenPair(user, sessionId);

        db.RefreshTokens.Add(new RefreshToken
        {
            Id = sessionId,
            UserId = user.Id,
            TokenHash = tokens.RefreshTokenHash,
            ExpiresAt = tokens.RefreshExpiresAt,
            CreatedAt = now,
            UpdatedAt = now,
        });

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            return _responses.Conflict<SocialAuthResponse>(
                "This social account could not be linked due to a conflict. Please try again.",
                ApiErrorCodes.Conflict);
        }

        var userDto = await AuthMapper.ToDtoAsync(db, user, cancellationToken);
        return _responses.Success(new SocialAuthResponse(
            tokens.AccessToken,
            tokens.RefreshToken,
            tokens.ExpiresAt,
            tokens.ExpiresIn,
            userDto,
            string.IsNullOrWhiteSpace(user.PhoneNumber),
            isNewUser));
    }

    private static string ResolveFullName(string? requestFullName, string? claimsFullName, string normalizedEmail)
    {
        var candidate = !string.IsNullOrWhiteSpace(requestFullName)
            ? requestFullName.Trim()
            : !string.IsNullOrWhiteSpace(claimsFullName)
                ? claimsFullName.Trim()
                : normalizedEmail.Split('@')[0];

        if (string.IsNullOrWhiteSpace(candidate))
        {
            candidate = "Jadded User";
        }

        return candidate.Length > 160 ? candidate[..160] : candidate;
    }
}
