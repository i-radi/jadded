using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Files;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

/// <summary>
/// The effects of deleting an account, shared by self-service deletion and deletion on request by an admin.
/// The caller holds the user-sessions lock, writes the audit entry, saves, and invalidates access tokens.
/// </summary>
public sealed class AccountDeletionService(IApplicationDBContext db)
{
    public static readonly TimeSpan EvidenceHold = TimeSpan.FromDays(30);

    public async Task DeleteAsync(User user, Guid actorId, DateTime now, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(user);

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
        user.DeletedBy = actorId;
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
            login.DeletedBy = actorId;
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
            otp.DeletedBy = actorId;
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
            listing.DeletedBy = actorId;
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
                photo.DeletedBy = actorId;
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

        // The reveal still counts in the KPIs, without saying who made it.
        var reveals = await db.ListingContactReveals
            .Where(r => r.UserId == user.Id)
            .ToListAsync(cancellationToken);

        foreach (var reveal in reveals)
        {
            reveal.UserId = null;
        }

        await QueueFilesAsync(user.Id, now, cancellationToken);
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
        foreach (var prefix in new[] { $"listings/{owner}/", $"{UserAvatarStorage.Prefix}/{owner}/", $"{PaymentProofStorage.Prefix}/{owner}/", $"{ListingVideos.Prefix}/{owner}/" })
        {
            await PendingFileDeletions.QueueAsync(db, prefix, isPrefix: true, notBefore, now, cancellationToken);
        }
    }
}
