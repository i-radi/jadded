using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.Auth;

public sealed record DeleteMyAccountRequest : IRequest<Response<Unit>>, ITransactionalRequest;

public sealed class DeleteMyAccountHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IAccessTokenStateCheck accessTokenStateCheck,
    IFileStorage fileStorage,
    TimeProvider timeProvider,
    ILogger<DeleteMyAccountHandler> logger)
    : ResponseHandler, IRequestHandler<DeleteMyAccountRequest, Response<Unit>>
{
    public async Task<Response<Unit>> Handle(DeleteMyAccountRequest request, CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == currentUser.Id, cancellationToken);
        if (user is null)
        {
            return NotFound<Unit>("User not found.", ApiErrorCodes.UserNotFound);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        user.FullName = "Deleted User";
        user.Email = $"deleted-{user.Id:N}@deleted.jadded.local";
        user.PhoneNumber = null;
        user.IsPhoneVerified = false;
        user.ShowroomName = null;
        var avatarStorageKey = user.AvatarStorageKey;
        user.AvatarStorageKey = null;
        user.AvatarUrl = null;
        user.IsVerifiedMerchant = false;
        user.MerchantVerifiedAt = null;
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

        var externalLogins = await db.UserExternalLogins
            .Where(x => x.UserId == user.Id)
            .ToListAsync(cancellationToken);

        foreach (var login in externalLogins)
        {
            login.IsDeleted = true;
            login.DeletedAt = now;
            login.DeletedBy = user.Id;
            login.UpdatedAt = now;
        }

        var activeOtps = await db.OtpCodes
            .Where(x => x.UserId == user.Id)
            .ToListAsync(cancellationToken);

        foreach (var otp in activeOtps)
        {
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

        await db.SaveChangesAsync(cancellationToken);
        await UserAvatarStorage.TryDeleteAsync(fileStorage, avatarStorageKey, logger);
        accessTokenStateCheck.InvalidateUser(user.Id);
        return NoContent();
    }
}
