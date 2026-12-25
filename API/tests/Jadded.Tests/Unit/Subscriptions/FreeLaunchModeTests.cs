using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminModeration;
using Jadded.Application.Features.AdminSubscriptions;
using Jadded.Application.Features.Config;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Subscriptions;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Discovery;

namespace Jadded.Tests.Unit.Subscriptions;

/// <summary>STORY-055: paid plans off, limits by account type, individuals-first ranking, purchase guards.</summary>
public sealed class FreeLaunchModeTests
{
    private static async Task<List<string>> FeedAsync(DiscoveryWorld world, ListPublicListingsRequest request, FakeAppSettingsStore settings)
    {
        var response = await new ListPublicListingsHandler(world.Db, DiscoveryTestUser.Guest, settings, world.Clock)
            .Handle(request, CancellationToken.None);
        Assert.All(response.Data!.Items, i => Assert.False(i.IsFeatured));
        return response.Data.Items.Select(i => i.Title).ToList();
    }

    [Fact]
    public async Task Quota_WhilePaidDisabled_ComesOnlyFromAccountType()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var settings = new FakeAppSettingsStore()
            .With(SubscriptionSettingKeys.LaunchPromoEnabled, true)
            .With(SubscriptionSettingKeys.LaunchPromoPlanCode, SubscriptionPlanCodes.HomeRefresh);
        var quotas = SubscriptionTestKit.QuotaProvider(db, settings, world.Clock);

        Assert.Equal(new SellerQuota("free", 5, 30), await quotas.GetQuotaAsync(world.Individual.Id, CancellationToken.None));
        Assert.Equal(new SellerQuota("free", 3, 30), await quotas.GetQuotaAsync(world.Merchant.Id, CancellationToken.None));
        // An unlimited subscription is ignored.
        Assert.Equal(new SellerQuota("free", 5, 30), await quotas.GetQuotaAsync(world.ProSeller.Id, CancellationToken.None));

        settings.With(LaunchSettings.FreeLimitMerchantKey, 7).With(LaunchSettings.FreeDurationDaysKey, 45);
        Assert.Equal(new SellerQuota("free", 7, 45), await quotas.GetQuotaAsync(world.Merchant.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Quota_WhilePaidEnabled_IsTheFreeBaseOrThePlan_WhicheverIsLarger()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var settings = new FakeAppSettingsStore()
            .With(LaunchSettings.PaidPlansEnabledKey, true)
            .With(LaunchSettings.FreeDurationDaysKey, 40);
        var quotas = SubscriptionTestKit.QuotaProvider(db, settings, world.Clock);

        Assert.Equal(new SellerQuota(SubscriptionPlanCodes.Starter, 5, 40), await quotas.GetQuotaAsync(world.Individual.Id, CancellationToken.None));
        Assert.Equal(new SellerQuota(SubscriptionPlanCodes.Starter, 3, 40), await quotas.GetQuotaAsync(world.Merchant.Id, CancellationToken.None));
        Assert.Equal(new SellerQuota(SubscriptionPlanCodes.ProUnlimited, null, 40), await quotas.GetQuotaAsync(world.ProSeller.Id, CancellationToken.None));

        var fullMove = await db.SubscriptionPlans.SingleAsync(p => p.Code == SubscriptionPlanCodes.FullMove);
        SubscriptionTestKit.AddSubscription(db, world.Merchant.Id, fullMove, SubscriptionStatuses.Active, world.Now.AddDays(-1), world.Now.AddDays(29));
        await db.SaveChangesAsync();
        Assert.Equal(20, (await quotas.GetQuotaAsync(world.Merchant.Id, CancellationToken.None)).MaxActiveListings);
    }

    [Fact]
    public async Task Feed_WhilePaidDisabled_RanksByBand_ThenIndividualFirst_ThenNewest_IgnoringPlansAndBoosts()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var settings = new FakeAppSettingsStore();

        var boosted = world.AddListing(world.Merchant, world.Smouha, "Same merchant boosted", createdHoursAgo: 1);
        boosted.IsFeatured = true;
        boosted.FeaturedUntil = world.Now.AddDays(3);
        world.AddListing(world.Individual, world.Smouha, "Same individual", createdHoursAgo: 9);
        world.AddListing(world.Merchant, world.SidiGaber, "Near merchant", createdHoursAgo: 2);
        world.AddListing(world.Individual, world.Mid, "Mid individual", createdHoursAgo: 8);
        world.AddListing(world.Individual, world.SidiGaber, "Near individual", createdHoursAgo: 20);
        world.AddListing(world.Individual, world.Far, "Far individual", createdHoursAgo: 2);
        world.AddListing(world.ProSeller, world.BorgElArab, "Beyond pro", createdHoursAgo: 3);
        await db.SaveChangesAsync();

        // SidiGaber and Mid share band 1: recency decides, not exact distance.
        Assert.Equal(
            [
                "Same individual", "Same merchant boosted",
                "Mid individual", "Near individual", "Near merchant",
                "Far individual",
                "Beyond pro",
            ],
            await FeedAsync(world, new ListPublicListingsRequest(DistrictId: world.Smouha.Id), settings));

        // Without a district everything is one band.
        Assert.Equal(
            [
                "Far individual", "Beyond pro", "Mid individual", "Same individual", "Near individual",
                "Same merchant boosted", "Near merchant",
            ],
            await FeedAsync(world, new ListPublicListingsRequest(), settings));

        // Paging follows the same order.
        Assert.Equal(
            ["Mid individual", "Near individual"],
            await FeedAsync(world, new ListPublicListingsRequest(DistrictId: world.Smouha.Id, Page: 2, PageSize: 2), settings));
    }

    [Fact]
    public void FreeLaunchRanking_TranslatesToPostgresSql()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseNpgsql("Host=localhost;Database=jadded_model_check")
            .Options;
        using var db = new ApplicationDBContext(options);
        var listings = PublicListingQueries.Visible(db, new DateTime(2026, 6, 15, 12, 0, 0, DateTimeKind.Utc));

        foreach (var origin in new[] { null, new FeedOrigin(31.2156, 29.9420, Guid.NewGuid()) })
        {
            var sql = PublicListingQueries.FreeLaunchRankedIds(db, listings, origin).Skip(20).Take(20).ToQueryString();
            Assert.Contains("ORDER BY", sql, StringComparison.Ordinal);
            Assert.Contains("LIMIT", sql, StringComparison.Ordinal);
            Assert.DoesNotContain("user_subscriptions", sql, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task PurchaseEndpoints_WhilePaidDisabled_Return403PaidPlansDisabled()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var settings = new FakeAppSettingsStore();
        var user = new DiscoveryTestUser(world.Individual.Id);
        var storage = new FakeFileStorage();
        var provider = new FakePaymentProvider();

        var checkout = await new CreateSubscriptionCheckoutHandler(
                db,
                user,
                SubscriptionTestKit.PaymentOptions(settings, paymob: true),
                provider,
                Options.Create(new PublicWebOptions()),
                world.Clock,
                settings,
                NullLogger<CreateSubscriptionCheckoutHandler>.Instance)
            .Handle(new CreateSubscriptionCheckoutRequest(SubscriptionPlanCodes.HomeRefresh, "Paymob"), CancellationToken.None);
        using var content = new MemoryStream([0xFF, 0xD8, 0xFF]);
        var upload = await new UploadPaymentProofScreenshotHandler(storage, user, settings)
            .Handle(new UploadPaymentProofScreenshotRequest(content, content.Length), CancellationToken.None);
        var proof = await new SubmitManualPaymentProofHandler(db, user, SubscriptionTestKit.PaymentOptions(settings), storage, settings, world.Clock)
            .Handle(new SubmitManualPaymentProofRequest(SubscriptionPlanCodes.HomeRefresh, "InstaPay", "REF-1", "x"), CancellationToken.None);
        var boost = await new BoostListingHandler(db, user, SubscriptionTestKit.Resolver(db, settings, world.Clock), settings, world.Clock)
            .Handle(new BoostListingRequest(Guid.NewGuid()), CancellationToken.None);

        Assert.All(
            new (HttpStatusCode Status, string? Code)[]
            {
                (checkout.StatusCode, checkout.ErrorCode),
                (upload.StatusCode, upload.ErrorCode),
                (proof.StatusCode, proof.ErrorCode),
                (boost.StatusCode, boost.ErrorCode),
            },
            r => Assert.Equal((HttpStatusCode.Forbidden, ApiErrorCodes.PaidPlansDisabled), (r.Status, r.Code)));
        Assert.Empty(storage.Files);
        Assert.Empty(provider.Checkouts);
    }

    [Fact]
    public async Task ModerationQueue_WhilePaidDisabled_IsPlainFifo()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.AddListing(world.Individual, world.Smouha, "Older", createdHoursAgo: 5).Status = ListingStatuses.PendingReview;
        world.AddListing(world.ProSeller, world.Smouha, "Newer pro", createdHoursAgo: 1).Status = ListingStatuses.PendingReview;
        await db.SaveChangesAsync();

        var queue = await new ListModerationQueuePagedHandler(db, new FakeAppSettingsStore(), world.Clock)
            .Handle(new ListModerationQueuePagedRequest(1, 20, null, null, null, null), CancellationToken.None);

        Assert.Equal(["Older", "Newer pro"], queue.Data!.Items.Select(i => i.Title).ToList());
    }

    [Fact]
    public async Task PublicConfig_DefaultsMatchTheSeeds_AndFeatureFlagsUpdateThem()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var settings = new FakeAppSettingsStore();
        var config = new GetPublicConfigHandler(settings);
        var update = new UpdateFeatureFlagsHandler(db, settings, new DiscoveryTestUser(Guid.NewGuid()), world.Clock);
        var request = new UpdateFeatureFlagsRequest(false, null, null, 25m, false);

        Assert.Equal(new PublicConfigDto(false, false, 5, 3, 30), (await config.Handle(new GetPublicConfigRequest(), CancellationToken.None)).Data);

        var saved = await update.Handle(
            request with { PaidPlansEnabled = true, IndividualsOnlyDefault = true, FreeLimitIndividual = 8, FreeLimitMerchant = 2, FreeDurationDays = 60 },
            CancellationToken.None);
        Assert.True(saved.Succeeded);

        // Omitted fields keep their values.
        Assert.True((await update.Handle(request, CancellationToken.None)).Succeeded);
        Assert.Equal(new PublicConfigDto(true, true, 8, 2, 60), (await config.Handle(new GetPublicConfigRequest(), CancellationToken.None)).Data);

        foreach (var invalid in new[]
                 {
                     request with { FreeLimitIndividual = 0 },
                     request with { FreeLimitMerchant = 101 },
                     request with { FreeDurationDays = 0 },
                     request with { FreeDurationDays = 366 },
                 })
        {
            var response = await update.Handle(invalid, CancellationToken.None);
            Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        }
    }
}
