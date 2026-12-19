using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.Listings;

public static partial class ListingExpirationProcessor
{
    public const int BatchSize = 500;

    public static async Task<int> ExpireDueListingsAsync(
        IApplicationDBContext db,
        IListingNotificationDispatcher notifier,
        TimeProvider clock,
        ILogger logger,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(notifier);
        ArgumentNullException.ThrowIfNull(clock);
        ArgumentNullException.ThrowIfNull(logger);

        var now = clock.GetUtcNow().UtcDateTime;

        var dueListings = await db.Listings
            .Where(l => l.Status == ListingStatuses.Approved
                        && l.ExpiresAt != null
                        && l.ExpiresAt <= now)
            .OrderBy(l => l.ExpiresAt)
            .Take(BatchSize)
            .ToListAsync(cancellationToken);

        if (dueListings.Count == 0)
        {
            return 0;
        }

        foreach (var listing in dueListings)
        {
            listing.Status = ListingStatuses.Expired;
            listing.IsFeatured = false;
            listing.UpdatedAt = now;

            db.AuditLogs.Add(new AuditLogRecord
            {
                Id = Guid.NewGuid(),
                ActorId = Guid.Empty,
                Action = "LISTING_EXPIRED",
                Target = $"listing:{listing.Id}",
                OldValue = ListingStatuses.Approved,
                NewValue = ListingStatuses.Expired,
                CreatedAt = now,
                UpdatedAt = now,
            });
        }

        await db.SaveChangesAsync(cancellationToken);

        foreach (var listing in dueListings)
        {
            try
            {
                await notifier.NotifyListingExpiredAsync(
                    listing.SellerId,
                    listing.Id,
                    listing.Title,
                    cancellationToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogNotificationFailed(logger, ex, listing.Id, listing.SellerId);
            }
        }

        return dueListings.Count;
    }

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "Failed to dispatch listing expiration notification for ListingId={ListingId}, SellerId={SellerId}")]
    private static partial void LogNotificationFailed(ILogger logger, Exception ex, Guid listingId, Guid sellerId);
}
