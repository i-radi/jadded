using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.Listings;

internal static class ListingSlots
{
    /// <summary>Shared with listing creation so two requests cannot take the same last slot.</summary>
    public static string LockKey(Guid sellerId) => $"listing-create:{sellerId:N}";

    public static async Task<Response<T>?> RequireFreeSlotAsync<T>(
        ResponseHandler responses,
        IApplicationDBContext db,
        ISellerQuotaProvider quotaProvider,
        Guid sellerId,
        DateTime now,
        CancellationToken ct)
    {
        var quota = await quotaProvider.GetQuotaAsync(sellerId, ct);
        var used = await db.Listings.AsNoTracking().CountAsync(ListingLifecycle.OccupiesSlot(sellerId, now), ct);

        return quota.IsReached(used)
            ? responses.Forbidden<T>(
                $"You have reached the limit of {quota.MaxActiveListings} active listings.",
                ApiErrorCodes.ListingQuotaExceeded)
            : null;
    }
}
