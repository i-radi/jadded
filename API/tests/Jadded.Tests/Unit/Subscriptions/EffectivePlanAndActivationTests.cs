using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.AdminModeration;
using Jadded.Application.Features.Config;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Subscriptions;
using Jadded.Tests.Unit.Discovery;

namespace Jadded.Tests.Unit.Subscriptions;

public sealed class EffectivePlanAndActivationTests
{
    internal static SubscriptionPlan Plan(DiscoveryWorld world, string code) =>
        world.Db.SubscriptionPlans.Single(p => p.Code == code);

    internal static CreateListingRequest ListingRequest(DiscoveryWorld world, Guid sellerId) =>
        new(
            world.Fridges.Id,
            world.Smouha.Id,
            "Toshiba Refrigerator 16ft",
            "Clean working refrigerator used for 2 years in Smouha",
            2500m,
            true,
            ListingConditions.UsedGood,
            null,
            false,
            "{}",
            Enumerable.Range(0, 3)
                .Select(i => new ListingPhotoInput(
                    $"listings/{sellerId:N}/photo-{i}.jpg",
                    $"https://cdn.jadded.eg/listings/{sellerId:N}/photo-{i}.jpg",
                    "image/jpeg",
                    1024,
                    i == 0))
                .ToList());

    internal static CreateListingHandler CreateListing(DiscoveryWorld world, Guid sellerId, IAppSettingsStore settings) =>
        new(
            world.Db,
            new DiscoveryTestUser(sellerId),
            SubscriptionTestKit.QuotaProvider(world.Db, settings, world.Clock),
            settings,
            new NoOpListingNotifier(),
            new FakeHeaderAccessor(),
            world.Clock,
            NullLogger<CreateListingHandler>.Instance,
            new FakeFileStorage());

    [Fact]
    public async Task EffectivePlan_ActiveSubscriptionInsideItsWindow_Wins_AndAnEndedOneDoesNot()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var settings = SubscriptionTestKit.PaidSettings();
        var resolver = SubscriptionTestKit.Resolver(db, settings, world.Clock);

        var pro = await resolver.ResolveAsync(world.ProSeller.Id, CancellationToken.None);
        Assert.Equal(SubscriptionPlanCodes.ProUnlimited, pro.Code);
        Assert.Equal(EffectivePlanSources.Subscription, pro.Source);
        Assert.Null(pro.MaxActiveListings);
        Assert.NotNull(pro.SubscriptionId);
        Assert.True(pro.AnalyticsEnabled);

        // Still flagged Active in the database, but its window passed and the daily job never ran.
        world.Clock.Advance(TimeSpan.FromDays(26));
        var ended = await resolver.ResolveAsync(world.ProSeller.Id, CancellationToken.None);
        Assert.Equal(SubscriptionPlanCodes.Starter, ended.Code);
        Assert.Equal(EffectivePlanSources.Free, ended.Source);
        Assert.Null(ended.SubscriptionId);
        Assert.False(ended.AnalyticsEnabled);
        Assert.Equal(SubscriptionStatuses.Active, (await db.UserSubscriptions.SingleAsync()).Status);
    }

    [Fact]
    public async Task EffectivePlan_LaunchPromo_AppliesWithoutEndDateOrBeforeIt_AndStopsAfterIt()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var settings = SubscriptionTestKit.PaidSettings()
            .With(SubscriptionSettingKeys.LaunchPromoEnabled, true)
            .With(SubscriptionSettingKeys.LaunchPromoPlanCode, SubscriptionPlanCodes.HomeRefresh);
        var resolver = SubscriptionTestKit.Resolver(db, settings, world.Clock);

        var openEnded = await resolver.ResolveAsync(world.Individual.Id, CancellationToken.None);
        Assert.Equal(SubscriptionPlanCodes.HomeRefresh, openEnded.Code);
        Assert.Equal(EffectivePlanSources.LaunchPromo, openEnded.Source);
        Assert.Equal(5, openEnded.MaxActiveListings);
        Assert.Null(openEnded.SubscriptionId);
        Assert.False(openEnded.HasActiveSubscription);
        Assert.True(openEnded.AnalyticsEnabled);

        settings.With(SubscriptionSettingKeys.LaunchPromoEndsAt, world.Now.AddDays(2).ToString("O"));
        Assert.Equal(EffectivePlanSources.LaunchPromo, (await resolver.ResolveAsync(world.Individual.Id, CancellationToken.None)).Source);

        world.Clock.Advance(TimeSpan.FromDays(3));
        var afterEnd = await resolver.ResolveAsync(world.Individual.Id, CancellationToken.None);
        Assert.Equal(SubscriptionPlanCodes.Starter, afterEnd.Code);
        Assert.Equal(EffectivePlanSources.Free, afterEnd.Source);

        // A real subscription beats the promo; an inactive promo plan falls back to starter.
        Assert.Equal(EffectivePlanSources.Subscription, (await resolver.ResolveAsync(world.ProSeller.Id, CancellationToken.None)).Source);
        settings.With<string?>(SubscriptionSettingKeys.LaunchPromoEndsAt, null);
        Plan(world, SubscriptionPlanCodes.HomeRefresh).IsActive = false;
        await db.SaveChangesAsync();
        Assert.Equal(EffectivePlanSources.Free, (await resolver.ResolveAsync(world.Individual.Id, CancellationToken.None)).Source);
    }

    [Fact]
    public async Task EffectivePlan_WithoutAStarterRow_FallsBackToTheLegacyListingSettings()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        db.SubscriptionPlans.Remove(world.StarterPlan);
        await db.SaveChangesAsync();

        var settings = SubscriptionTestKit.PaidSettings()
            .With(LaunchSettings.FreeDurationDaysKey, 14)
            .With(SubscriptionSettingKeys.DefaultMaxActiveListings, 3)
            .WithRaw(SubscriptionSettingKeys.DefaultListingDurationDays, "21");
        var plan = await SubscriptionTestKit.Resolver(db, settings, world.Clock).ResolveAsync(world.Individual.Id, CancellationToken.None);

        Assert.Equal(SubscriptionPlanCodes.Starter, plan.Code);
        Assert.Equal(EffectivePlanSources.Free, plan.Source);
        Assert.Equal(3, plan.MaxActiveListings);
        Assert.Equal(21, plan.ListingDurationDays);
    }

    [Fact]
    public async Task Quota_FollowsTheEffectivePlan_FreeSellerStopsAtOne_PromoAtFive_UnlimitedNever()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var settings = SubscriptionTestKit.PaidSettings();

        var free = CreateListing(world, world.Individual.Id, settings);
        Assert.True((await free.Handle(ListingRequest(world, world.Individual.Id), CancellationToken.None)).Succeeded);
        var blocked = await free.Handle(ListingRequest(world, world.Individual.Id), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Forbidden, blocked.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingQuotaExceeded, blocked.ErrorCode);

        // Turning the promo on lifts the same seller to 5 slots at once.
        settings.With(SubscriptionSettingKeys.LaunchPromoEnabled, true)
            .With(SubscriptionSettingKeys.LaunchPromoPlanCode, SubscriptionPlanCodes.HomeRefresh);
        Assert.True((await free.Handle(ListingRequest(world, world.Individual.Id), CancellationToken.None)).Succeeded);

        var quota = await new GetSellerQuotaHandler(db, new DiscoveryTestUser(world.Individual.Id), SubscriptionTestKit.QuotaProvider(db, settings, world.Clock), world.Clock)
            .Handle(new GetSellerQuotaRequest(), CancellationToken.None);
        Assert.Equal(SubscriptionPlanCodes.HomeRefresh, quota.Data!.PlanCode);
        Assert.Equal(5, quota.Data.MaxActiveListings);
        Assert.Equal(2, quota.Data.ActiveListingsCount);
        Assert.Equal(3, quota.Data.RemainingSlots);

        var unlimited = CreateListing(world, world.ProSeller.Id, settings);
        for (var i = 0; i < 3; i++)
        {
            Assert.True((await unlimited.Handle(ListingRequest(world, world.ProSeller.Id), CancellationToken.None)).Succeeded);
        }

        var proQuota = await new GetSellerQuotaHandler(db, new DiscoveryTestUser(world.ProSeller.Id), SubscriptionTestKit.QuotaProvider(db, settings, world.Clock), world.Clock)
            .Handle(new GetSellerQuotaRequest(), CancellationToken.None);
        Assert.Equal(SubscriptionPlanCodes.ProUnlimited, proQuota.Data!.PlanCode);
        Assert.Null(proQuota.Data.MaxActiveListings);
        Assert.Null(proQuota.Data.RemainingSlots);
        Assert.Equal(3, proQuota.Data.ActiveListingsCount);
    }

    [Fact]
    public async Task ListingDuration_ComesFromTheSellersEffectivePlanWhenApproved()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var fullMove = Plan(world, SubscriptionPlanCodes.FullMove);
        fullMove.ListingDurationDays = 45;
        SubscriptionTestKit.AddSubscription(db, world.Merchant.Id, fullMove, SubscriptionStatuses.Active, world.Now.AddDays(-1), world.Now.AddDays(29));
        var paid = world.AddListing(world.Merchant, world.Smouha, "Paid seller");
        var free = world.AddListing(world.Individual, world.Smouha, "Free seller");
        paid.Status = free.Status = ListingStatuses.PendingReview;
        await db.SaveChangesAsync();

        var handler = new ApproveListingHandler(
            db,
            new DiscoveryTestUser(Guid.NewGuid()),
            SubscriptionTestKit.QuotaProvider(db, null, world.Clock),
            new NoOpListingNotifier(),
            world.Clock,
            NullLogger<ApproveListingHandler>.Instance);

        var paidResult = await handler.Handle(new ApproveListingRequest(paid.Id, null), CancellationToken.None);
        var freeResult = await handler.Handle(new ApproveListingRequest(free.Id, null), CancellationToken.None);

        Assert.Equal(world.Now.AddDays(45), paidResult.Data!.ExpiresAt);
        Assert.Equal(world.Now.AddDays(30), freeResult.Data!.ExpiresAt);
    }

    [Fact]
    public async Task Activation_FirstPurchase_StartsA30DayCycleNow_AndIsIdempotent()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var notifier = new RecordingSubscriptionNotifier();
        var activator = SubscriptionTestKit.Activator(db, notifier, world.Clock);
        var pending = SubscriptionTestKit.AddSubscription(
            db, world.Individual.Id, Plan(world, SubscriptionPlanCodes.HomeRefresh), SubscriptionStatuses.PendingPayment, world.Now.AddDays(-2), world.Now.AddDays(28));
        await db.SaveChangesAsync();

        var first = await activator.ActivateAsync(pending.Id, " tx-1 ", Guid.Empty, CancellationToken.None);
        Assert.True(first.Activated);
        Assert.Equal(SubscriptionStatuses.Active, pending.Status);
        Assert.Equal(world.Now, pending.StartsAt);
        Assert.Equal(world.Now.AddDays(30), pending.EndsAt);
        Assert.Equal(world.Now, pending.ActivatedAt);
        Assert.Equal("tx-1", pending.ExternalTransactionId);
        Assert.Contains("SUBSCRIPTION_ACTIVATED", await db.AuditLogs.Select(a => a.Action).ToListAsync());

        world.Clock.Advance(TimeSpan.FromDays(3));
        var again = await activator.ActivateAsync(pending.Id, "tx-other", Guid.Empty, CancellationToken.None);
        Assert.True(again.Found);
        Assert.False(again.Activated);
        Assert.Equal("tx-1", pending.ExternalTransactionId);
        Assert.Equal(world.Now.AddDays(27), pending.EndsAt);
        Assert.Single(notifier.Sent);
        Assert.Equal((SubscriptionPushTypes.Activated, world.Individual.Id, pending.Id, "Home Refresh"), notifier.Sent[0]);

        Assert.False((await activator.ActivateAsync(Guid.NewGuid(), null, Guid.Empty, CancellationToken.None)).Found);
    }

    [Fact]
    public async Task Activation_DifferentPlan_StartsFresh_SamePlan_ExtendsFromCurrentEnd_OneActivePerUser()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var activator = SubscriptionTestKit.Activator(db, new RecordingSubscriptionNotifier(), world.Clock);
        var current = await db.UserSubscriptions.SingleAsync(s => s.UserId == world.ProSeller.Id);
        var currentEnd = current.EndsAt; // 25 days from now

        // Same plan while active: extends from the current end date by 30 days.
        var renewal = SubscriptionTestKit.AddSubscription(db, world.ProSeller.Id, world.ProPlan, SubscriptionStatuses.PendingPayment, world.Now, world.Now.AddDays(30));
        await db.SaveChangesAsync();
        await activator.ActivateAsync(renewal.Id, null, Guid.Empty, CancellationToken.None);

        Assert.Equal(SubscriptionStatuses.Cancelled, current.Status);
        Assert.Equal(SubscriptionStatuses.Active, renewal.Status);
        Assert.Equal(world.Now, renewal.StartsAt);
        Assert.Equal(currentEnd.AddDays(30), renewal.EndsAt);

        // Different plan: fresh 30 days from now, the running one is cancelled.
        var switched = SubscriptionTestKit.AddSubscription(
            db, world.ProSeller.Id, Plan(world, SubscriptionPlanCodes.FullMove), SubscriptionStatuses.PendingPayment, world.Now, world.Now.AddDays(30));
        await db.SaveChangesAsync();
        await activator.ActivateAsync(switched.Id, null, Guid.Empty, CancellationToken.None);

        Assert.Equal(SubscriptionStatuses.Cancelled, renewal.Status);
        Assert.Equal(world.Now.AddDays(30), switched.EndsAt);
        Assert.Equal(1, await db.UserSubscriptions.CountAsync(s => s.UserId == world.ProSeller.Id && s.Status == SubscriptionStatuses.Active));

        var effective = await SubscriptionTestKit.Resolver(db, null, world.Clock).ResolveAsync(world.ProSeller.Id, CancellationToken.None);
        Assert.Equal(SubscriptionPlanCodes.FullMove, effective.Code);
        Assert.Equal(switched.Id, effective.SubscriptionId);
    }

    [Fact]
    public async Task Activation_SamePlanAfterTheOldOneEnded_StartsFresh_AndMarksTheStaleRowExpired()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var stale = await db.UserSubscriptions.SingleAsync(s => s.UserId == world.ProSeller.Id);
        world.Clock.Advance(TimeSpan.FromDays(40));

        var renewal = SubscriptionTestKit.AddSubscription(db, world.ProSeller.Id, world.ProPlan, SubscriptionStatuses.PendingPayment, world.Now, world.Now.AddDays(30));
        await db.SaveChangesAsync();
        await SubscriptionTestKit.Activator(db, new RecordingSubscriptionNotifier(), world.Clock)
            .ActivateAsync(renewal.Id, null, Guid.Empty, CancellationToken.None);

        Assert.Equal(SubscriptionStatuses.Expired, stale.Status);
        Assert.Equal(world.Now.AddDays(30), renewal.EndsAt);
    }

    private sealed class NoOpListingNotifier : IListingNotificationDispatcher
    {
        public Task NotifyListingTakenDownAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRestoredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingsRestoredAfterUnbanAsync(Guid sellerId, int restoredCount, int expiredCount, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken) => Task.CompletedTask;

        public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
