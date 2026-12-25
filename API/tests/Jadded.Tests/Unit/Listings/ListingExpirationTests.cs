using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Listings;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Listings;

public sealed class ListingExpirationTests
{
    [Fact]
    public async Task ExpireDueListingsAsync_ExpiresOnlyDueApprovedListings_LogsAuditAndNotifies()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        await using var db = CreateInMemoryDb();

        var dueListing = MakeListing("Due Listing", ListingStatuses.Approved, now.AddMinutes(-1), isFeatured: true);
        var futureListing = MakeListing("Future Listing", ListingStatuses.Approved, now.AddDays(5), isFeatured: true);
        var nullExpiryListing = MakeListing("Null Expiry", ListingStatuses.Approved, null, isFeatured: true);
        var pendingPastListing = MakeListing("Pending Past", ListingStatuses.PendingReview, now.AddDays(-1), isFeatured: false);

        db.Listings.AddRange(dueListing, futureListing, nullExpiryListing, pendingPastListing);
        await db.SaveChangesAsync();

        var notifier = new SpyNotifier();
        var expiredCount = await ListingExpirationProcessor.ExpireDueListingsAsync(
            db,
            notifier,
            clock,
            NullLogger.Instance,
            CancellationToken.None);

        Assert.Equal(1, expiredCount);

        var loadedDue = await db.Listings.SingleAsync(x => x.Id == dueListing.Id);
        Assert.Equal(ListingStatuses.Expired, loadedDue.Status);
        Assert.False(loadedDue.IsFeatured);

        Assert.Equal(ListingStatuses.Approved, (await db.Listings.SingleAsync(x => x.Id == futureListing.Id)).Status);
        Assert.True((await db.Listings.SingleAsync(x => x.Id == futureListing.Id)).IsFeatured);
        Assert.Equal(ListingStatuses.Approved, (await db.Listings.SingleAsync(x => x.Id == nullExpiryListing.Id)).Status);
        Assert.Equal(ListingStatuses.PendingReview, (await db.Listings.SingleAsync(x => x.Id == pendingPastListing.Id)).Status);

        var audit = await db.AuditLogs.SingleAsync();
        Assert.Equal("LISTING_EXPIRED", audit.Action);
        Assert.Equal($"listing:{dueListing.Id}", audit.Target);

        Assert.Single(notifier.Notified);
        Assert.Equal((dueListing.SellerId, dueListing.Id, "Due Listing"), notifier.Notified[0]);
    }

    [Fact]
    public async Task ExpireDueListingsAsync_NotificationFailureIsNonFatal_ListingRemainsExpired()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        await using var db = CreateInMemoryDb();

        var dueListing = MakeListing("Due Listing", ListingStatuses.Approved, now.AddMinutes(-5), isFeatured: true);
        db.Listings.Add(dueListing);
        await db.SaveChangesAsync();

        var throwingNotifier = new ThrowingNotifier();
        var expiredCount = await ListingExpirationProcessor.ExpireDueListingsAsync(
            db,
            throwingNotifier,
            clock,
            NullLogger.Instance,
            CancellationToken.None);

        Assert.Equal(1, expiredCount);
        var loaded = await db.Listings.SingleAsync(x => x.Id == dueListing.Id);
        Assert.Equal(ListingStatuses.Expired, loaded.Status);
        Assert.False(loaded.IsFeatured);
    }

    private static Listing MakeListing(string title, string status, DateTime? expiresAt, bool isFeatured) => new()
    {
        Id = Guid.NewGuid(),
        SellerId = Guid.NewGuid(),
        CategoryId = Guid.NewGuid(),
        GovernorateId = Guid.NewGuid(),
        DistrictId = Guid.NewGuid(),
        Title = title,
        Description = "Clean appliance listing in Alexandria",
        PriceEgp = 3000m,
        Condition = ListingConditions.UsedGood,
        Status = status,
        ExpiresAt = expiresAt,
        IsFeatured = isFeatured,
        AttributesJson = "{}",
    };

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"listing-exp-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class SpyNotifier : IListingNotificationDispatcher
    {
        public Task NotifyListingTakenDownAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRestoredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingsRestoredAfterUnbanAsync(Guid sellerId, int restoredCount, int expiredCount, CancellationToken cancellationToken) => Task.CompletedTask;
        public List<(Guid SellerId, Guid ListingId, string Title)> Notified { get; } = [];

        public Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken) => Task.CompletedTask;

        public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken)
        {
            Notified.Add((sellerId, listingId, title));
            return Task.CompletedTask;
        }

        public Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken) => Task.CompletedTask;
    }

    private sealed class ThrowingNotifier : IListingNotificationDispatcher
    {
        public Task NotifyListingTakenDownAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRestoredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingsRestoredAfterUnbanAsync(Guid sellerId, int restoredCount, int expiredCount, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken) => Task.CompletedTask;

        public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) =>
            Task.FromException(new InvalidOperationException("Push service down"));

        public Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
