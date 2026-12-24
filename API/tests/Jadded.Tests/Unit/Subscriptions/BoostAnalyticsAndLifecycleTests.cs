using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Jadded.Application.Common.Bases;
using Jadded.Application.Features.AdminModeration;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Subscriptions;
using Jadded.Domain.Users;
using Jadded.Tests.Unit.Discovery;

namespace Jadded.Tests.Unit.Subscriptions;

public sealed class BoostAnalyticsAndLifecycleTests
{
    private static Task<Response<BoostListingResponse>> BoostAsync(DiscoveryWorld world, Guid userId, Guid listingId, FakeAppSettingsStore? settings = null) =>
        new BoostListingHandler(world.Db, new DiscoveryTestUser(userId), SubscriptionTestKit.Resolver(world.Db, settings, world.Clock), settings ?? SubscriptionTestKit.PaidSettings(), world.Clock)
            .Handle(new BoostListingRequest(listingId), CancellationToken.None);

    private static Task<Response<MySubscriptionResponse>> MineAsync(DiscoveryWorld world, Guid userId, FakeAppSettingsStore? settings = null) =>
        new GetMySubscriptionHandler(world.Db, new DiscoveryTestUser(userId), SubscriptionTestKit.Resolver(world.Db, settings, world.Clock), world.Clock)
            .Handle(new GetMySubscriptionRequest(), CancellationToken.None);

    /// <summary>The Merchant on Full Move: 2 boosts per cycle.</summary>
    private static async Task<UserSubscription> SubscribeMerchantAsync(DiscoveryWorld world)
    {
        var subscription = SubscriptionTestKit.AddSubscription(
            world.Db,
            world.Merchant.Id,
            EffectivePlanAndActivationTests.Plan(world, SubscriptionPlanCodes.FullMove),
            SubscriptionStatuses.Active,
            world.Now.AddDays(-2),
            world.Now.AddDays(28));
        await world.Db.SaveChangesAsync();
        return subscription;
    }

    [Fact]
    public async Task Boost_FeaturesTheListingFor7Days_AndSpendsOneOfThePlansBoosts()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var subscription = await SubscribeMerchantAsync(world);
        var first = world.AddListing(world.Merchant, world.Smouha, "First");
        var second = world.AddListing(world.Merchant, world.Smouha, "Second");
        var third = world.AddListing(world.Merchant, world.Smouha, "Third");
        await db.SaveChangesAsync();

        var boosted = await BoostAsync(world, world.Merchant.Id, first.Id);
        Assert.Equal(HttpStatusCode.OK, boosted.StatusCode);
        Assert.Equal(new BoostListingResponse(first.Id, true, world.Now.AddDays(7), 1), boosted.Data);
        Assert.True(first.IsFeatured);
        Assert.Equal(world.Now.AddDays(7), first.FeaturedUntil);

        var row = await db.ListingBoosts.SingleAsync();
        Assert.Equal((first.Id, world.Merchant.Id, subscription.Id), (row.ListingId, row.UserId, row.SubscriptionId));
        Assert.Contains("LISTING_BOOSTED", await db.AuditLogs.Select(a => a.Action).ToListAsync());
        Assert.Equal(1, (await MineAsync(world, world.Merchant.Id)).Data!.BoostsRemaining);

        // GET /api/listings/mine carries the running boost so clients can hide the Boost button.
        async Task<SellerListingSummaryDto> MineRowAsync(Guid listingId) =>
            (await new ListMyListingsHandler(db, new DiscoveryTestUser(world.Merchant.Id), SubscriptionTestKit.PaidSettings(), world.Clock)
                .Handle(new ListMyListingsRequest(1, 20), CancellationToken.None)).Data!.Items.Single(i => i.Id == listingId);

        Assert.Equal((true, world.Now.AddDays(7)), ((await MineRowAsync(first.Id)).IsFeatured, (await MineRowAsync(first.Id)).FeaturedUntil));
        Assert.Equal((false, null), ((await MineRowAsync(second.Id)).IsFeatured, (await MineRowAsync(second.Id)).FeaturedUntil));

        var already = await BoostAsync(world, world.Merchant.Id, first.Id);
        Assert.Equal(HttpStatusCode.Conflict, already.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingAlreadyBoosted, already.ErrorCode);

        Assert.Equal(0, (await BoostAsync(world, world.Merchant.Id, second.Id)).Data!.BoostsRemaining);

        var exhausted = await BoostAsync(world, world.Merchant.Id, third.Id);
        Assert.Equal(HttpStatusCode.Forbidden, exhausted.StatusCode);
        Assert.Equal(ApiErrorCodes.BoostNotAvailable, exhausted.ErrorCode);
        Assert.False(third.IsFeatured);

        // Once the 7 days are over the same listing can be boosted again, in a new paid cycle.
        world.Clock.Advance(TimeSpan.FromDays(8));
        Assert.True(first.IsFeatured); // the stored flag is stale; the window decides
        Assert.Equal((false, null), ((await MineRowAsync(first.Id)).IsFeatured, (await MineRowAsync(first.Id)).FeaturedUntil));
        var renewal = SubscriptionTestKit.AddSubscription(
            db, world.Merchant.Id, EffectivePlanAndActivationTests.Plan(world, SubscriptionPlanCodes.FullMove), SubscriptionStatuses.PendingPayment, world.Now, world.Now.AddDays(30));
        await db.SaveChangesAsync();
        await SubscriptionTestKit.Activator(db, new RecordingSubscriptionNotifier(), world.Clock).ActivateAsync(renewal.Id, null, Guid.Empty, CancellationToken.None);
        Assert.Equal(1, (await BoostAsync(world, world.Merchant.Id, first.Id)).Data!.BoostsRemaining);
    }

    [Fact]
    public async Task Boost_Errors_NotFound_NotOwner_NotPublished_AndPlansWithoutBoosts()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        await SubscribeMerchantAsync(world);
        var live = world.AddListing(world.Merchant, world.Smouha, "Live");
        var pending = world.AddListing(world.Merchant, world.Smouha, "Pending");
        pending.Status = ListingStatuses.PendingReview;
        var lapsed = world.AddListing(world.Merchant, world.Smouha, "Lapsed");
        lapsed.ExpiresAt = world.Now.AddMinutes(-1);
        var freeSellers = world.AddListing(world.Individual, world.Smouha, "Free seller");
        var proSellers = world.AddListing(world.ProSeller, world.Smouha, "Pro seller");
        await db.SaveChangesAsync();

        async Task ExpectAsync(HttpStatusCode status, string code, Task<Response<BoostListingResponse>> call)
        {
            var response = await call;
            Assert.Equal(status, response.StatusCode);
            Assert.Equal(code, response.ErrorCode);
        }

        await ExpectAsync(HttpStatusCode.NotFound, ApiErrorCodes.ListingNotFound, BoostAsync(world, world.Merchant.Id, Guid.NewGuid()));
        await ExpectAsync(HttpStatusCode.Forbidden, ApiErrorCodes.ListingForbidden, BoostAsync(world, world.Buyer.Id, live.Id));
        await ExpectAsync(HttpStatusCode.Conflict, ApiErrorCodes.ListingNotBoostable, BoostAsync(world, world.Merchant.Id, pending.Id));
        await ExpectAsync(HttpStatusCode.Conflict, ApiErrorCodes.ListingNotBoostable, BoostAsync(world, world.Merchant.Id, lapsed.Id));

        // Free seller, a plan with 0 boosts, and a Launch Promo (which grants limits but no boosts).
        await ExpectAsync(HttpStatusCode.Forbidden, ApiErrorCodes.BoostNotAvailable, BoostAsync(world, world.Individual.Id, freeSellers.Id));
        await ExpectAsync(HttpStatusCode.Forbidden, ApiErrorCodes.BoostNotAvailable, BoostAsync(world, world.ProSeller.Id, proSellers.Id));
        var promo = SubscriptionTestKit.PaidSettings()
            .With(SubscriptionSettingKeys.LaunchPromoEnabled, true)
            .With(SubscriptionSettingKeys.LaunchPromoPlanCode, SubscriptionPlanCodes.FullMove);
        await ExpectAsync(HttpStatusCode.Forbidden, ApiErrorCodes.BoostNotAvailable, BoostAsync(world, world.Individual.Id, freeSellers.Id, promo));

        Assert.Empty(await db.ListingBoosts.ToListAsync());
    }

    [Fact]
    public async Task MySubscription_ShowsPlanSlotsAndPending_AndGatesAnalyticsToPaidPlans()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var subscription = await SubscribeMerchantAsync(world);
        foreach (var seller in new[] { world.Merchant, world.Individual })
        {
            var older = world.AddListing(seller, world.Smouha, "Older", createdHoursAgo: 5);
            older.ViewCount = 40;
            older.PhoneClickCount = 7;
            older.WhatsAppClickCount = 3;
            var newer = world.AddListing(seller, world.Smouha, "Newer", createdHoursAgo: 1);
            newer.Status = ListingStatuses.PendingReview;
            var sold = world.AddListing(seller, world.Smouha, "Sold", createdHoursAgo: 9);
            sold.Status = ListingStatuses.Sold;
        }

        await db.SaveChangesAsync();

        var paid = (await MineAsync(world, world.Merchant.Id)).Data!;
        Assert.Equal(SubscriptionPlanCodes.FullMove, paid.Plan.Code);
        Assert.Equal(EffectivePlanSources.Subscription, paid.Source);
        Assert.Equal(subscription.Id, paid.SubscriptionId);
        Assert.Equal(subscription.EndsAt, paid.EndsAt);
        Assert.Equal((2, 20, 18), (paid.UsedSlots, paid.MaxSlots, paid.RemainingSlots));
        Assert.Equal(2, paid.BoostsRemaining);
        Assert.Null(paid.Pending);
        Assert.True(paid.AnalyticsEnabled);
        Assert.Equal(["Newer", "Older"], paid.Listings.Select(l => l.Title).ToArray());
        var stats = paid.Listings[1];
        Assert.Equal((40, 7, 3), (stats.ViewCount, stats.PhoneClickCount, stats.WhatsAppClickCount));

        var free = (await MineAsync(world, world.Individual.Id)).Data!;
        Assert.Equal(SubscriptionPlanCodes.Starter, free.Plan.Code);
        Assert.Equal(EffectivePlanSources.Free, free.Source);
        Assert.Null(free.SubscriptionId);
        Assert.Equal((2, 1, 0), (free.UsedSlots, free.MaxSlots, free.RemainingSlots));
        Assert.Equal(0, free.BoostsRemaining);
        Assert.False(free.AnalyticsEnabled);
        Assert.Equal(2, free.Listings.Count);
        Assert.All(free.Listings, l => Assert.Equal((0, 0, 0), (l.ViewCount, l.PhoneClickCount, l.WhatsAppClickCount)));

        // Launch Promo: paid-plan analytics without a subscription; unlimited plans report null slots.
        var promo = SubscriptionTestKit.PaidSettings()
            .With(SubscriptionSettingKeys.LaunchPromoEnabled, true)
            .With(SubscriptionSettingKeys.LaunchPromoPlanCode, SubscriptionPlanCodes.HomeRefresh);
        var promoted = (await MineAsync(world, world.Individual.Id, promo)).Data!;
        Assert.Equal(EffectivePlanSources.LaunchPromo, promoted.Source);
        Assert.True(promoted.AnalyticsEnabled);
        Assert.Equal(40, promoted.Listings.Single(l => l.Title == "Older").ViewCount);

        var unlimited = (await MineAsync(world, world.ProSeller.Id)).Data!;
        Assert.Null(unlimited.MaxSlots);
        Assert.Null(unlimited.RemainingSlots);

        // A checkout waiting for payment shows as pending.
        var waiting = SubscriptionTestKit.AddSubscription(
            db, world.Individual.Id, world.ProPlan, SubscriptionStatuses.PendingPayment, world.Now, world.Now.AddDays(30), SubscriptionPaymentMethods.Kashier);
        await db.SaveChangesAsync();
        var pending = (await MineAsync(world, world.Individual.Id)).Data!.Pending!;
        Assert.Equal((waiting.Id, SubscriptionPlanCodes.ProUnlimited, SubscriptionPaymentMethods.Kashier), (pending.SubscriptionId, pending.PlanCode, pending.PaymentMethod));
        Assert.Null(pending.ManualProofStatus);
    }

    [Fact]
    public async Task Lifecycle_ExpiresEndedSubscriptions_AndRemindsOnce3DaysBeforeTheEnd()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var notifier = new RecordingSubscriptionNotifier();
        var fullMove = EffectivePlanAndActivationTests.Plan(world, SubscriptionPlanCodes.FullMove);
        var pro = await db.UserSubscriptions.SingleAsync(s => s.UserId == world.ProSeller.Id); // ends in 25 days
        var ended = SubscriptionTestKit.AddSubscription(db, world.Merchant.Id, fullMove, SubscriptionStatuses.Active, world.Now.AddDays(-31), world.Now.AddHours(-1));
        var endingSoon = SubscriptionTestKit.AddSubscription(db, world.Individual.Id, fullMove, SubscriptionStatuses.Active, world.Now.AddDays(-28), world.Now.AddDays(2));
        var unpaid = SubscriptionTestKit.AddSubscription(db, world.Buyer.Id, fullMove, SubscriptionStatuses.PendingPayment, world.Now.AddDays(-40), world.Now.AddDays(-10));
        await db.SaveChangesAsync();

        var first = await SubscriptionLifecycleProcessor.RunAsync(db, notifier, world.Clock, CancellationToken.None);

        Assert.Equal(new SubscriptionLifecycleResult(1, 1), first);
        Assert.Equal(SubscriptionStatuses.Expired, ended.Status);
        Assert.Equal(world.Now, ended.ExpiredNotifiedAt);
        Assert.Equal(SubscriptionStatuses.Active, endingSoon.Status);
        Assert.Equal(world.Now, endingSoon.ExpiryReminderSentAt);
        Assert.Equal(SubscriptionStatuses.Active, pro.Status);
        Assert.Null(pro.ExpiryReminderSentAt);
        Assert.Equal(SubscriptionStatuses.PendingPayment, unpaid.Status);
        Assert.Equal(
            [
                (SubscriptionPushTypes.Expired, world.Merchant.Id, ended.Id, "Full Move"),
                (SubscriptionPushTypes.Expiring, world.Individual.Id, endingSoon.Id, "Full Move"),
            ],
            notifier.Sent);
        Assert.Equal("SUBSCRIPTION_EXPIRED", (await db.AuditLogs.SingleAsync()).Action);

        // Running again the same day sends nothing twice.
        var second = await SubscriptionLifecycleProcessor.RunAsync(db, notifier, world.Clock, CancellationToken.None);
        Assert.Equal(new SubscriptionLifecycleResult(0, 0), second);
        Assert.Equal(2, notifier.Sent.Count);

        // Two days later the reminded subscription ends: one "expired" message, no second reminder.
        world.Clock.Advance(TimeSpan.FromDays(2).Add(TimeSpan.FromMinutes(1)));
        var third = await SubscriptionLifecycleProcessor.RunAsync(db, notifier, world.Clock, CancellationToken.None);
        Assert.Equal(new SubscriptionLifecycleResult(1, 0), third);
        Assert.Equal(SubscriptionStatuses.Expired, endingSoon.Status);
        Assert.Equal((SubscriptionPushTypes.Expired, world.Individual.Id, endingSoon.Id, "Full Move"), notifier.Sent[2]);
    }

    [Fact]
    public async Task Notifications_SendEmailAndPushToEveryDevice_AndDropTokensTheProviderRejects()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var subscriptionId = Guid.NewGuid();
        db.DevicePushTokens.AddRange(
            new DevicePushToken { Id = Guid.NewGuid(), UserId = world.Individual.Id, Token = "ExponentPushToken[good]", Platform = PushPlatforms.Ios },
            new DevicePushToken { Id = Guid.NewGuid(), UserId = world.Individual.Id, Token = "ExponentPushToken[dead]", Platform = PushPlatforms.Android },
            new DevicePushToken { Id = Guid.NewGuid(), UserId = world.Merchant.Id, Token = "ExponentPushToken[other]", Platform = PushPlatforms.Android });
        await db.SaveChangesAsync();

        var email = new RecordingEmailSender();
        var push = new FakePushSender();
        push.InvalidTokens.Add("ExponentPushToken[dead]");
        var dispatcher = new SubscriptionNotificationDispatcher(db, email, push, new FakeHeaderAccessor(), NullLogger<SubscriptionNotificationDispatcher>.Instance);

        await dispatcher.NotifyActivatedAsync(world.Individual.Id, subscriptionId, "عِزال", "Full Move", world.Now.AddDays(30), CancellationToken.None);

        Assert.Equal(world.Individual.Email, Assert.Single(email.Sent).To);
        Assert.Equal(2, push.Sent.Count);
        Assert.All(push.Sent, m =>
        {
            Assert.Equal(SubscriptionPushTypes.Activated, m.Data!["type"]);
            Assert.Equal(subscriptionId.ToString(), m.Data["subscriptionId"]);
        });
        Assert.Equal(
            ["ExponentPushToken[good]", "ExponentPushToken[other]"],
            (await db.DevicePushTokens.Select(t => t.Token).ToListAsync()).Order().ToArray());

        await dispatcher.NotifyPaymentProofRejectedAsync(world.Individual.Id, subscriptionId, "Amount does not match", CancellationToken.None);
        await dispatcher.NotifyExpiringAsync(world.Individual.Id, subscriptionId, "عِزال", "Full Move", world.Now.AddDays(3), CancellationToken.None);
        await dispatcher.NotifyExpiredAsync(world.Individual.Id, subscriptionId, "عِزال", "Full Move", CancellationToken.None);
        Assert.Equal(4, email.Sent.Count);
        Assert.Equal(
            [SubscriptionPushTypes.PaymentProofRejected, SubscriptionPushTypes.Expiring, SubscriptionPushTypes.Expired],
            push.Sent.Skip(2).Select(m => m.Data!["type"]).ToArray());
        Assert.Equal("subscription_activated", SubscriptionPushTypes.Activated);
        Assert.Equal("payment_proof_rejected", SubscriptionPushTypes.PaymentProofRejected);
        Assert.Equal("subscription_expiring", SubscriptionPushTypes.Expiring);
        Assert.Equal("subscription_expired", SubscriptionPushTypes.Expired);
    }

    [Fact]
    public async Task ModerationQueue_ReviewsHigherPlansFirst_ThenOldestFirst()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var fullMove = EffectivePlanAndActivationTests.Plan(world, SubscriptionPlanCodes.FullMove);
        SubscriptionTestKit.AddSubscription(db, world.Merchant.Id, fullMove, SubscriptionStatuses.Active, world.Now.AddDays(-1), world.Now.AddDays(29));

        // The Buyer's top-tier subscription ended yesterday (row still Active): no priority.
        SubscriptionTestKit.AddSubscription(db, world.Buyer.Id, world.ProPlan, SubscriptionStatuses.Active, world.Now.AddDays(-31), world.Now.AddDays(-1));

        Listing Pending(User seller, string title, double hoursAgo)
        {
            var listing = world.AddListing(seller, world.Smouha, title, createdHoursAgo: hoursAgo);
            listing.Status = ListingStatuses.PendingReview;
            return listing;
        }

        Pending(world.Individual, "free-oldest", 30);
        Pending(world.Buyer, "lapsed-pro", 20);
        Pending(world.Merchant, "fullmove-older", 10);
        Pending(world.Merchant, "fullmove-newer", 5);
        Pending(world.ProSeller, "pro-newest", 1);
        await db.SaveChangesAsync();

        var queue = await new ListModerationQueuePagedHandler(db, SubscriptionTestKit.PaidSettings(), world.Clock)
            .Handle(new ListModerationQueuePagedRequest(1, 20, null, null, null, null), CancellationToken.None);

        Assert.Equal(
            ["pro-newest", "fullmove-older", "fullmove-newer", "free-oldest", "lapsed-pro"],
            queue.Data!.Items.Select(i => i.Title).ToArray());
    }
}
