using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Files;
using Jadded.Application.Features.Subscriptions;
using Jadded.Application.Integrations;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public sealed record DeleteMyAccountRequest(
    string? Password = null,
    string? Provider = null,
    string? IdToken = null,
    string? AppleAuthorizationCode = null) : IRequest<Response<Unit>>, ITransactionalRequest;

public sealed class DeleteMyAccountHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IPasswordHasherService passwordHasher,
    IExternalIdentityVerifier externalIdentityVerifier,
    IAuthThrottle throttle,
    IPessimisticLockService lockService,
    IPostCommitActions postCommit,
    IAccessTokenStateCheck accessTokenStateCheck,
    IAppleTokenRevoker appleTokens,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<DeleteMyAccountRequest, Response<Unit>>
{
    public static readonly TimeSpan MaxReauthTokenAge = TimeSpan.FromMinutes(10);
    public static readonly TimeSpan EvidenceHold = TimeSpan.FromDays(30);

    public async Task<Response<Unit>> Handle(DeleteMyAccountRequest request, CancellationToken cancellationToken)
    {
        await lockService.AcquireAdvisoryLockAsync(LockKeys.UserSessions(currentUser.Id), cancellationToken);

        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == currentUser.Id, cancellationToken);
        if (user is null)
        {
            return NotFound<Unit>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (user.Role == UserRoles.Admin)
        {
            return Forbidden<Unit>("Admin accounts cannot delete themselves.", ApiErrorCodes.AdminSelfDeleteNotAllowed);
        }

        var (refused, proof) = await VerifyIdentityAsync(user, request, cancellationToken);
        if (refused is not null)
        {
            return refused;
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        user.FullName = "Deleted User";
        user.Email = $"deleted-{user.Id:N}@deleted.jadded.local";
        user.PhoneNumber = null;
        user.IsPhoneVerified = false;
        user.ShowroomName = null;
        user.AvatarStorageKey = null;
        user.AvatarUrl = null;
        user.IsVerifiedMerchant = false;
        user.MerchantVerifiedAt = null;
        user.SignupUtmSource = null;
        user.SignupUtmMedium = null;
        user.SignupUtmCampaign = null;
        user.SignupUtmContent = null;
        user.SignupReferrerHost = null;
        user.SignupLandingPath = null;
        user.IsActive = false;
        user.IsDeleted = true;
        user.DeletedAt = now;
        user.DeletedBy = user.Id;
        user.UpdatedAt = now;

        var activeTokens = await db.RefreshTokens
            .Where(t => t.UserId == user.Id && t.RevokedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAt = now;
            token.UpdatedAt = now;
        }

        // Unlinked and consumed rows are included: they still hold the email address.
        var externalLogins = await db.UserExternalLogins
            .IgnoreQueryFilters()
            .Where(x => x.UserId == user.Id)
            .ToListAsync(cancellationToken);

        foreach (var login in externalLogins)
        {
            login.ProviderEmail = null;
            login.IsDeleted = true;
            login.DeletedAt = now;
            login.DeletedBy = user.Id;
            login.UpdatedAt = now;
        }

        var activeOtps = await db.OtpCodes
            .IgnoreQueryFilters()
            .Where(x => x.UserId == user.Id)
            .ToListAsync(cancellationToken);

        foreach (var otp in activeOtps)
        {
            otp.Destination = string.Empty;
            otp.ConsumedAt ??= now;
            otp.IsDeleted = true;
            otp.DeletedAt = now;
            otp.DeletedBy = user.Id;
            otp.UpdatedAt = now;
        }

        var userListings = await db.Listings
            .Where(l => l.SellerId == user.Id)
            .ToListAsync(cancellationToken);

        var listingIds = userListings.Select(l => l.Id).ToList();
        foreach (var listing in userListings)
        {
            listing.IsFeatured = false;
            listing.IsDeleted = true;
            listing.DeletedAt = now;
            listing.DeletedBy = user.Id;
            listing.UpdatedAt = now;
        }

        if (listingIds.Count > 0)
        {
            var listingPhotos = await db.ListingPhotos
                .Where(p => listingIds.Contains(p.ListingId))
                .ToListAsync(cancellationToken);

            foreach (var photo in listingPhotos)
            {
                photo.IsDeleted = true;
                photo.DeletedAt = now;
                photo.DeletedBy = user.Id;
                photo.UpdatedAt = now;
            }
        }

        // Favorites are personal data with no historical value: remove them physically.
        var favorites = await db.ListingFavorites
            .Where(f => f.UserId == user.Id)
            .ToListAsync(cancellationToken);

        db.ListingFavorites.RemoveRange(favorites);

        var blocks = await db.UserBlocks
            .Where(b => b.BlockerId == user.Id || b.BlockedId == user.Id)
            .ToListAsync(cancellationToken);

        db.UserBlocks.RemoveRange(blocks);

        // A deleted account must not receive pushes on any device.
        var pushTokens = await db.DevicePushTokens
            .Where(t => t.UserId == user.Id)
            .ToListAsync(cancellationToken);

        db.DevicePushTokens.RemoveRange(pushTokens);

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = user.Id,
            Action = "USER_SELF_DELETED",
            Target = $"user:{user.Id}",
            Details = "User confirmed self-service account deletion.",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await QueueFilesAsync(user.Id, now, cancellationToken);

        await db.SaveChangesAsync(cancellationToken);
        var appleCode = request.AppleAuthorizationCode?.Trim();
        var appleClientId = proof?.Provider == ExternalAuthProviders.Apple ? proof.Audience : null;
        await postCommit.RunAfterCommitAsync(async ct =>
        {
            accessTokenStateCheck.InvalidateUser(user.Id);
            if (!string.IsNullOrEmpty(appleCode))
            {
                // Best effort: the account is already gone, whatever Apple answers.
                await appleTokens.RevokeAsync(appleCode, appleClientId, ct);
            }
        });
        return NoContent();
    }

    /// <summary>Null when the caller proved who they are. Never 401: clients would treat that as an expired session.</summary>
    private async Task<(Response<Unit>? Refused, ExternalIdentityClaims? Proof)> VerifyIdentityAsync(
        User user,
        DeleteMyAccountRequest request,
        CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(request.IdToken))
        {
            return await VerifyFreshTokenAsync(user.Id, request.Provider, request.IdToken, cancellationToken);
        }

        if (string.IsNullOrEmpty(request.Password) || string.IsNullOrWhiteSpace(user.PasswordHash))
        {
            return (BadRequest<Unit>("Confirm your password or sign in again to delete the account.", ApiErrorCodes.ReauthRequired), null);
        }

        var subject = user.Id.ToString("N");
        if (await throttle.ReserveAsync(ThrottleScopes.PasswordCheck, subject, null, cancellationToken) is { } wait)
        {
            return (TooManyRequests<Unit>(
                "Too many failed attempts. Please try again later.",
                ApiErrorCodes.TooManyAttempts,
                wait), null);
        }

        if (!passwordHasher.VerifyPassword(request.Password, user.PasswordHash))
        {
            return (BadRequest<Unit>("The current password is incorrect.", ApiErrorCodes.PasswordCurrentInvalid), null);
        }

        await throttle.ResetAsync(ThrottleScopes.PasswordCheck, subject, null, cancellationToken);
        return (null, null);
    }

    private async Task<(Response<Unit>? Refused, ExternalIdentityClaims? Proof)> VerifyFreshTokenAsync(
        Guid userId,
        string? provider,
        string idToken,
        CancellationToken cancellationToken)
    {
        var name = provider?.Trim().ToLowerInvariant();
        var claims = name switch
        {
            ExternalAuthProviders.Google => await externalIdentityVerifier.VerifyGoogleIdTokenAsync(idToken, cancellationToken),
            ExternalAuthProviders.Apple => await externalIdentityVerifier.VerifyAppleIdTokenAsync(idToken, cancellationToken),
            _ => null,
        };

        var now = timeProvider.GetUtcNow();
        if (claims?.IssuedAt is { } issuedAt
            && now - issuedAt <= MaxReauthTokenAge
            && await db.UserExternalLogins.AnyAsync(
                x => x.UserId == userId && x.Provider == name && x.ProviderSubject == claims.Subject,
                cancellationToken))
        {
            return (null, claims);
        }

        return (Forbidden<Unit>("The sign-in could not be confirmed. Please sign in again.", ApiErrorCodes.ReauthFailed), null);
    }

    private async Task QueueFilesAsync(Guid userId, DateTime now, CancellationToken cancellationToken)
    {
        // Photos of a reported listing are evidence, so everything is held until the report can be handled.
        // Read separately: IgnoreQueryFilters would otherwise also count deleted reports.
        var listingIds = await db.Listings.IgnoreQueryFilters()
            .Where(l => l.SellerId == userId)
            .Select(l => l.Id)
            .ToListAsync(cancellationToken);
        var hasOpenReport = await db.ListingReports.AnyAsync(
            r => r.Status == ListingReportStatuses.Open && listingIds.Contains(r.ListingId),
            cancellationToken);
        var notBefore = hasOpenReport ? now.Add(EvidenceHold) : now;

        var owner = userId.ToString("N");
        foreach (var prefix in new[] { $"listings/{owner}/", $"{UserAvatarStorage.Prefix}/{owner}/", $"{PaymentProofStorage.Prefix}/{owner}/" })
        {
            await PendingFileDeletions.QueueAsync(db, prefix, isPrefix: true, notBefore, now, cancellationToken);
        }
    }
}
