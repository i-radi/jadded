using Microsoft.Extensions.Logging;

namespace Jadded.Application.Features.Listings;

public interface IListingNotificationDispatcher
{
    Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken);
}

public sealed partial class LoggingListingNotificationDispatcher(
    ILogger<LoggingListingNotificationDispatcher> logger) : IListingNotificationDispatcher
{
    public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken)
    {
        LogListingExpired(logger, sellerId, listingId, title);
        return Task.CompletedTask;
    }

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "Listing expired notification queued (in-app/push hook; Email=No): SellerId={SellerId}, ListingId={ListingId}, Title={Title}")]
    private static partial void LogListingExpired(ILogger logger, Guid sellerId, Guid listingId, string title);
}
