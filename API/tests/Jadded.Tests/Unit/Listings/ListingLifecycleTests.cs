using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Jadded.Application.Features.AdminModeration;
using Jadded.Application.Features.AdminUsers;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Tests.Unit.Discovery;
using Jadded.Tests.Unit.Subscriptions;

namespace Jadded.Tests.Unit.Listings;

/// <summary>STORY-048: quota past expiry, renew, reactivate, resubmit and the expiry reminder. Free limit is 5, 30 days.</summary>
public sealed class ListingLifecycleTests
{
    private static ISellerQuotaProvider Quotas(DiscoveryWorld world) =>
        SubscriptionTestKit.QuotaProvider(world.Db, new FakeAppSettingsStore(), world.Clock);

    private static DiscoveryTestUser Owner(DiscoveryWorld world) => new(world.Individual.Id);

    private static Listing Add(DiscoveryWorld world, string status, double? expiresInDays = 20, double? soldDaysAgo = null)
    {
        var listing = world.AddListing(world.Individual, world.Smouha, "Lifecycle item");
        listing.Status = status;
        listing.ExpiresAt = expiresInDays is { } days ? world.Now.AddDays(days) : null;
        listing.SoldAt = soldDaysAgo is { } ago ? world.Now.AddDays(-ago) : null;
        return listing;
    }

    private static void Fill(DiscoveryWorld world, int count)
    {
        for (var i = 0; i < count; i++)
        {
            Add(world, ListingStatuses.Approved);
        }
    }

    private static Task<Application.Common.Bases.Response<ListingDetailDto>> Renew(DiscoveryWorld world, Listing listing) =>
        new RenewListingHandler(world.Db, Owner(world), Quotas(world), world.Clock)
            .Handle(new RenewListingRequest(listing.Id), CancellationToken.None);

    private static Task<Application.Common.Bases.Response<ListingDetailDto>> Reactivate(DiscoveryWorld world, Listing listing) =>
        new ReactivateListingHandler(world.Db, Owner(world), Quotas(world), world.Clock)
            .Handle(new ReactivateListingRequest(listing.Id), CancellationToken.None);

    private static Task<Application.Common.Bases.Response<ListingDetailDto>> Resubmit(DiscoveryWorld world, Listing listing) =>
        new ResubmitListingHandler(world.Db, Owner(world), Quotas(world), world.Clock)
            .Handle(new ResubmitListingRequest(listing.Id), CancellationToken.None);

    [Fact]
    public async Task Quota_IgnoresApprovedListingsPastExpiry()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        Add(world, ListingStatuses.Approved, expiresInDays: -1);
        Add(world, ListingStatuses.Approved, expiresInDays: 0);
        Add(world, ListingStatuses.Approved, expiresInDays: 1);
        Add(world, ListingStatuses.Approved, expiresInDays: null);
        Add(world, ListingStatuses.PendingReview, expiresInDays: null);
        await db.SaveChangesAsync();

        var status = await new GetSellerQuotaHandler(db, Owner(world), Quotas(world), world.Clock)
            .Handle(new GetSellerQuotaRequest(), CancellationToken.None);

        Assert.Equal(3, status.Data!.ActiveListingsCount);
        Assert.Equal(2, status.Data.RemainingSlots);
    }

    [Fact]
    public async Task Quota_CountsListingsSuspendedByReports_UntilTheirPeriodEnds()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        Add(world, ListingStatuses.SuspendedByReports, expiresInDays: 5);
        Add(world, ListingStatuses.SuspendedByReports, expiresInDays: -1);
        await db.SaveChangesAsync();

        var status = await new GetSellerQuotaHandler(db, Owner(world), Quotas(world), world.Clock)
            .Handle(new GetSellerQuotaRequest(), CancellationToken.None);

        Assert.Equal(1, status.Data!.ActiveListingsCount);
    }

    [Theory]
    [InlineData(ListingStatuses.Expired, -10d)]
    [InlineData(ListingStatuses.Approved, -1d)]
    [InlineData(ListingStatuses.Approved, 7d)]
    public async Task Renew_GivesAFreshPeriod_WithoutReModeration(string status, double expiresInDays)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = Add(world, status, expiresInDays);
        listing.ExpiryReminderSentAt = world.Now.AddDays(-1);
        await db.SaveChangesAsync();

        var result = await Renew(world, listing);

        Assert.True(result.Succeeded);
        Assert.Equal(ListingStatuses.Approved, result.Data!.Status);
        Assert.Equal(world.Now.AddDays(30), result.Data.ExpiresAt);
        Assert.False(result.Data.CanRenew);
        Assert.Null((await db.Listings.SingleAsync(x => x.Id == listing.Id)).ExpiryReminderSentAt);
        Assert.Equal(HttpStatusCode.Conflict, (await Renew(world, listing)).StatusCode);
    }

    [Fact]
    public async Task Renew_RefusesEarlyOrWrongState_AndNeedsASlotOnlyWhenNotCounted()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var early = Add(world, ListingStatuses.Approved, 8);
        var sold = Add(world, ListingStatuses.Sold, 2, soldDaysAgo: 1);
        var live = Add(world, ListingStatuses.Approved, 2);
        var expired = Add(world, ListingStatuses.Expired, -2);
        Fill(world, 3); // early + live + 3 = 5 counted
        await db.SaveChangesAsync();

        Assert.Equal(ApiErrorCodes.ListingNotRenewable, (await Renew(world, early)).ErrorCode);
        Assert.Equal(ApiErrorCodes.ListingNotRenewable, (await Renew(world, sold)).ErrorCode);

        var full = await Renew(world, expired);
        Assert.Equal(HttpStatusCode.Forbidden, full.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingQuotaExceeded, full.ErrorCode);

        Assert.True((await Renew(world, live)).Succeeded);
    }

    [Fact]
    public async Task Reactivate_WithinSevenDays_KeepsFutureExpiryOrGrantsAFreshOne()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var unexpired = Add(world, ListingStatuses.Sold, 12, soldDaysAgo: 7);
        var lapsed = Add(world, ListingStatuses.Sold, -1, soldDaysAgo: 2);
        var tooOld = Add(world, ListingStatuses.Sold, 12, soldDaysAgo: 7.1);
        await db.SaveChangesAsync();

        var kept = await Reactivate(world, unexpired);
        Assert.Equal(ListingStatuses.Approved, kept.Data!.Status);
        Assert.Equal(world.Now.AddDays(12), kept.Data.ExpiresAt);
        Assert.Null(kept.Data.SoldAt);

        Assert.Equal(world.Now.AddDays(30), (await Reactivate(world, lapsed)).Data!.ExpiresAt);
        Assert.Equal(ApiErrorCodes.ListingNotReactivatable, (await Reactivate(world, tooOld)).ErrorCode);
    }

    [Fact]
    public async Task Reactivate_NeedsAFreeSlot()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var sold = Add(world, ListingStatuses.Sold, 12, soldDaysAgo: 1);
        Fill(world, 5);
        await db.SaveChangesAsync();

        Assert.Equal(ApiErrorCodes.ListingQuotaExceeded, (await Reactivate(world, sold)).ErrorCode);
    }

    [Fact]
    public async Task Resubmit_ModerationRejection_NeedsASlot_ThenReEntersReview()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = Add(world, ListingStatuses.PendingReview, null);
        await db.SaveChangesAsync();

        var rejected = await new RejectListingHandler(db, Owner(world), new NoOpNotifier(), world.Clock, NullLogger<RejectListingHandler>.Instance)
            .Handle(new RejectListingRequest(listing.Id, "Photos are unclear"), CancellationToken.None);
        Assert.True(rejected.Data!.CanResubmit);
        Assert.Equal(ListingRejectionSources.Moderation, listing.RejectionSource);

        Fill(world, 5);
        await db.SaveChangesAsync();
        Assert.Equal(ApiErrorCodes.ListingQuotaExceeded, (await Resubmit(world, listing)).ErrorCode);

        var other = await db.Listings.FirstAsync(x => x.Status == ListingStatuses.Approved);
        other.Status = ListingStatuses.Sold;
        for (var i = 0; i < 3; i++)
        {
            db.ListingPhotos.Add(new ListingPhoto { Id = Guid.NewGuid(), ListingId = listing.Id, StorageKey = $"k{i}", Url = $"u{i}", SortOrder = i });
        }

        await db.SaveChangesAsync();
        var result = await Resubmit(world, listing);

        Assert.True(result.Succeeded, result.ErrorCode);
        Assert.Equal(ListingStatuses.PendingReview, result.Data!.Status);
        Assert.Null(listing.RejectionSource);
    }

    [Theory]
    [InlineData(ListingRejectionSources.Takedown)]
    [InlineData(ListingRejectionSources.Reports)]
    [InlineData(ListingRejectionSources.Ban)]
    [InlineData(null)]
    public async Task FinalRejections_CannotBeEditedOrResubmitted(string? source)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = Add(world, ListingStatuses.Rejected, null);
        listing.RejectionSource = source;
        await db.SaveChangesAsync();

        var resubmit = await Resubmit(world, listing);
        Assert.Equal(HttpStatusCode.Conflict, resubmit.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingNotEditable, resubmit.ErrorCode);
        Assert.Equal(ApiErrorCodes.ListingNotEditable, (await Update(world, listing)).ErrorCode);
    }

    [Fact]
    public async Task Update_AllowsModerationRejected_ButNotApprovedPastExpiry()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var rejected = Add(world, ListingStatuses.Rejected, null);
        rejected.RejectionSource = ListingRejectionSources.Moderation;
        var lapsed = Add(world, ListingStatuses.Approved, -1);
        await db.SaveChangesAsync();

        // Gets past the status gate and fails on the (empty) photo list instead.
        Assert.Equal(ApiErrorCodes.ListingMinPhotosRequired, (await Update(world, rejected)).ErrorCode);
        Assert.Equal(ApiErrorCodes.ListingNotEditable, (await Update(world, lapsed)).ErrorCode);
    }

    [Fact]
    public async Task Ban_CoversApprovedListingsPastExpiry()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var lapsed = Add(world, ListingStatuses.Approved, -1);
        await db.SaveChangesAsync();

        await new BanUserHandler(db, new DiscoveryTestUser(Guid.NewGuid()), new NoOpTokenState(), new RecordingEmailSender(),
                Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.Resolver(db), world.Clock, NullLogger<BanUserHandler>.Instance)
            .Handle(new BanUserRequest(world.Individual.Id, "Scam listings"), CancellationToken.None);

        Assert.Equal(ListingStatuses.Rejected, lapsed.Status);
        Assert.Equal(ListingRejectionSources.Ban, lapsed.RejectionSource);
    }

    [Fact]
    public async Task ExpiryReminder_IsSentOncePerPeriod_AndOnlyWithinThreeDays()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var soon = Add(world, ListingStatuses.Approved, 3);
        Add(world, ListingStatuses.Approved, 3.5);
        Add(world, ListingStatuses.Approved, -1);
        Add(world, ListingStatuses.Sold, 1, soldDaysAgo: 1);
        await db.SaveChangesAsync();
        var notifier = new NoOpNotifier();

        Task<int> Run() => ListingExpirationProcessor.SendExpiryRemindersAsync(db, notifier, world.Clock, NullLogger.Instance, CancellationToken.None);

        Assert.Equal(1, await Run());
        Assert.Equal(0, await Run());
        Assert.Equal([soon.Id], notifier.Expiring);
    }

    [Fact]
    public async Task ListMine_ExposesLifecycleFlags()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var renewable = Add(world, ListingStatuses.Expired, -1);
        var reactivatable = Add(world, ListingStatuses.Sold, 5, soldDaysAgo: 1);
        var resubmittable = Add(world, ListingStatuses.Rejected, null);
        resubmittable.RejectionSource = ListingRejectionSources.Moderation;
        var final = Add(world, ListingStatuses.Rejected, null);
        final.RejectionSource = ListingRejectionSources.Reports;
        await db.SaveChangesAsync();

        var items = (await new ListMyListingsHandler(db, Owner(world), new FakeAppSettingsStore(), world.Clock)
            .Handle(new ListMyListingsRequest(), CancellationToken.None)).Data!.Items.ToDictionary(x => x.Id);

        Assert.Equal((true, false, false), Flags(items[renewable.Id]));
        Assert.Equal((false, true, false), Flags(items[reactivatable.Id]));
        Assert.Equal((false, false, true), Flags(items[resubmittable.Id]));
        Assert.Equal((false, false, false), Flags(items[final.Id]));

        static (bool, bool, bool) Flags(SellerListingSummaryDto x) => (x.CanRenew, x.CanReactivate, x.CanResubmit);
    }

    [Fact]
    public async Task ListMine_FiltersByEffectiveStatus_BeforeTheExpiryJobRuns()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var live = Add(world, ListingStatuses.Approved, 5);
        var lapsed = Add(world, ListingStatuses.Approved, -1);
        await db.SaveChangesAsync();

        async Task<HashSet<Guid>> Ids(string status) =>
            (await new ListMyListingsHandler(db, Owner(world), new FakeAppSettingsStore(), world.Clock)
                .Handle(new ListMyListingsRequest(PageSize: 100, Status: status), CancellationToken.None))
            .Data!.Items.Select(x => x.Id).ToHashSet();

        var approved = await Ids(ListingStatuses.Approved);
        var expired = await Ids(ListingStatuses.Expired);

        Assert.Contains(live.Id, approved);
        Assert.DoesNotContain(lapsed.Id, approved);
        Assert.Contains(lapsed.Id, expired);
        Assert.DoesNotContain(live.Id, expired);
    }

    private static Task<Application.Common.Bases.Response<ListingDetailDto>> Update(DiscoveryWorld world, Listing listing) =>
        new UpdateListingHandler(world.Db, Owner(world), world.Clock, new Jadded.Tests.Unit.Subscriptions.FakeFileStorage()).Handle(
            new UpdateListingRequest(listing.Id, listing.CategoryId, listing.DistrictId, "New title", "A long enough description",
                5000m, false, listing.Condition, null, false, "{}", []),
            CancellationToken.None);

    private sealed class NoOpTokenState : Application.Common.Interfaces.IAccessTokenStateCheck
    {
        public Task<Application.Common.Interfaces.AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public void InvalidateUser(Guid userId)
        {
        }
    }

    private sealed class NoOpNotifier : IListingNotificationDispatcher
    {
        public Task NotifyListingTakenDownAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRestoredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingsRestoredAfterUnbanAsync(Guid sellerId, int restoredCount, int expiredCount, CancellationToken cancellationToken) => Task.CompletedTask;
        public List<Guid> Expiring { get; } = [];

        public Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken)
        {
            Expiring.Add(listingId);
            return Task.CompletedTask;
        }

        public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
