using Jadded.Application.Features.Listings;

namespace Jadded.Tests.Unit.AdminUsers;

internal sealed class NoOpUnbanNotifier : IListingNotificationDispatcher
{
    public List<(Guid SellerId, int Restored, int Expired)> Unbans { get; } = [];

    public Task NotifyListingsRestoredAfterUnbanAsync(Guid sellerId, int restoredCount, int expiredCount, CancellationToken cancellationToken)
    {
        Unbans.Add((sellerId, restoredCount, expiredCount));
        return Task.CompletedTask;
    }

    public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
    public Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken) => Task.CompletedTask;
    public Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
    public Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken) => Task.CompletedTask;
    public Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
    public Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken) => Task.CompletedTask;
    public Task NotifyListingTakenDownAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
    public Task NotifyListingRestoredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
}
