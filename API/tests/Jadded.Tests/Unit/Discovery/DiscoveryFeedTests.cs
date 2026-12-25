using System.Net;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Subscriptions;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Discovery;

public sealed class DiscoveryFeedTests
{
    private static async Task<Response<PagedResult<PublicListingSummaryDto>>> FeedAsync(
        DiscoveryWorld world,
        ListPublicListingsRequest request,
        ICurrentUser? user = null,
        IAppSettingsStore? settings = null) =>
        await new ListPublicListingsHandler(world.Db, user ?? DiscoveryTestUser.Guest, settings ?? Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.PaidSettings(), world.Clock)
            .Handle(request, CancellationToken.None);

    private static List<string> Titles(Response<PagedResult<PublicListingSummaryDto>> response) =>
        response.Data!.Items.Select(i => i.Title).ToList();

    [Fact]
    public async Task Feed_ReturnsOnlyPubliclyVisibleListings()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;

        world.AddListing(world.Individual, world.Smouha, "Visible");
        world.AddListing(world.Individual, world.Smouha, "No expiry").ExpiresAt = null;
        world.AddListing(world.Individual, world.Smouha, "Pending").Status = ListingStatuses.PendingReview;
        world.AddListing(world.Individual, world.Smouha, "Rejected").Status = ListingStatuses.Rejected;
        world.AddListing(world.Individual, world.Smouha, "Sold").Status = ListingStatuses.Sold;
        world.AddListing(world.Individual, world.Smouha, "Suspended").Status = ListingStatuses.SuspendedByReports;
        world.AddListing(world.Individual, world.Smouha, "Expired status").Status = ListingStatuses.Expired;
        world.AddListing(world.Individual, world.Smouha, "Past expiry").ExpiresAt = world.Now.AddMinutes(-1);
        world.AddListing(world.BannedSeller, world.Smouha, "Banned seller");
        world.AddListing(world.Individual, world.InactiveDistrict, "Inactive district");
        var deleted = world.AddListing(world.Individual, world.Smouha, "Soft deleted");
        deleted.IsDeleted = true;
        deleted.DeletedAt = world.Now;
        await db.SaveChangesAsync();

        var response = await FeedAsync(world, new ListPublicListingsRequest());

        Assert.True(response.Succeeded);
        Assert.Equal(2, response.Data!.TotalCount);
        Assert.Equal(["No expiry", "Visible"], Titles(response).Order().ToList());
    }

    [Fact]
    public async Task Feed_HidesListingsOfDeletedSellers()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.AddListing(world.Merchant, world.Smouha, "Seller later deleted");
        world.AddListing(world.Individual, world.Smouha, "Still here");
        await db.SaveChangesAsync();

        world.Merchant.IsDeleted = true;
        world.Merchant.DeletedAt = world.Now;
        await db.SaveChangesAsync();

        var response = await FeedAsync(world, new ListPublicListingsRequest());
        Assert.Equal(["Still here"], Titles(response));
    }

    [Fact]
    public async Task Feed_NeverLeavesScopeGovernorate_EvenForProSellers()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.AddListing(world.Individual, world.Smouha, "Alex standard");
        world.AddListing(world.ProSeller, world.Maadi, "Cairo pro");
        await db.SaveChangesAsync();

        // No scope -> defaults to Alexandria.
        var defaultScope = await FeedAsync(world, new ListPublicListingsRequest());
        Assert.Equal(["Alex standard"], Titles(defaultScope));
        Assert.All(defaultScope.Data!.Items, i => Assert.Equal(world.Alexandria.Id, i.GovernorateId));

        // Explicit Alexandria, with and without an origin district and with the widest radius.
        foreach (var request in new[]
                 {
                     new ListPublicListingsRequest(GovernorateId: world.Alexandria.Id),
                     new ListPublicListingsRequest(DistrictId: world.Smouha.Id),
                     new ListPublicListingsRequest(DistrictId: world.Smouha.Id, RadiusKm: 25),
                 })
        {
            Assert.Equal(["Alex standard"], Titles(await FeedAsync(world, request)));
        }

        // A district wins over a mismatching governorateId: scope becomes the district's governorate.
        var districtWins = await FeedAsync(world, new ListPublicListingsRequest(GovernorateId: world.Cairo.Id, DistrictId: world.Smouha.Id));
        Assert.Equal(["Alex standard"], Titles(districtWins));

        var cairoScope = await FeedAsync(world, new ListPublicListingsRequest(GovernorateId: world.Cairo.Id));
        Assert.Equal(["Cairo pro"], Titles(cairoScope));
    }

    [Fact]
    public async Task Feed_UnknownScopeIs404_InactiveScopeIsEmptyPage()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.AddListing(world.Individual, world.Smouha, "Visible");
        await db.SaveChangesAsync();

        var unknownGov = await FeedAsync(world, new ListPublicListingsRequest(GovernorateId: Guid.NewGuid()));
        Assert.Equal(HttpStatusCode.NotFound, unknownGov.StatusCode);
        Assert.Equal(ApiErrorCodes.GovernorateNotFound, unknownGov.ErrorCode);

        var unknownDistrict = await FeedAsync(world, new ListPublicListingsRequest(DistrictId: Guid.NewGuid()));
        Assert.Equal(HttpStatusCode.NotFound, unknownDistrict.StatusCode);
        Assert.Equal(ApiErrorCodes.DistrictNotFound, unknownDistrict.ErrorCode);

        var inactiveGov = await FeedAsync(world, new ListPublicListingsRequest(GovernorateId: world.InactiveGovernorate.Id, Page: 2, PageSize: 5));
        Assert.Equal(HttpStatusCode.OK, inactiveGov.StatusCode);
        Assert.Empty(inactiveGov.Data!.Items);
        Assert.Equal(0, inactiveGov.Data.TotalCount);
        Assert.Equal(2, inactiveGov.Data.Page);
        Assert.Equal(5, inactiveGov.Data.PageSize);

        var inactiveDistrict = await FeedAsync(world, new ListPublicListingsRequest(DistrictId: world.InactiveDistrict.Id));
        Assert.Equal(HttpStatusCode.OK, inactiveDistrict.StatusCode);
        Assert.Empty(inactiveDistrict.Data!.Items);
    }

    [Fact]
    public async Task Feed_DefaultScopeFallsBackToFirstActiveGovernorate_WhenAlexandriaIsInactive()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.AddListing(world.Individual, world.Smouha, "Alex");
        world.AddListing(world.Individual, world.Maadi, "Cairo");
        world.Alexandria.IsActive = false;
        await db.SaveChangesAsync();

        Assert.Equal(["Cairo"], Titles(await FeedAsync(world, new ListPublicListingsRequest())));
    }

    [Fact]
    public async Task Feed_RadiusFiltersByHaversineDistance_AndOrdersNearestFirst()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;

        // Created oldest-first for the nearest ones, so distance (not recency) must drive the order.
        world.AddListing(world.Individual, world.Smouha, "Origin", createdHoursAgo: 50);
        world.AddListing(world.Individual, world.SidiGaber, "Near", createdHoursAgo: 40);
        world.AddListing(world.Individual, world.Mid, "Mid", createdHoursAgo: 30);
        world.AddListing(world.Individual, world.Far, "Far", createdHoursAgo: 20);
        world.AddListing(world.Individual, world.BorgElArab, "Borg", createdHoursAgo: 10);
        await db.SaveChangesAsync();

        var radius0 = await FeedAsync(world, new ListPublicListingsRequest(DistrictId: world.Smouha.Id, RadiusKm: 0));
        Assert.Equal(["Origin"], Titles(radius0));
        Assert.Equal(0.0, radius0.Data!.Items[0].DistanceKm);

        var radius10 = await FeedAsync(world, new ListPublicListingsRequest(DistrictId: world.Smouha.Id, RadiusKm: 10));
        Assert.Equal(["Origin", "Near", "Mid"], Titles(radius10));

        var radius25 = await FeedAsync(world, new ListPublicListingsRequest(DistrictId: world.Smouha.Id, RadiusKm: 25));
        Assert.Equal(["Origin", "Near", "Mid", "Far"], Titles(radius25));

        var wholeGovernorate = await FeedAsync(world, new ListPublicListingsRequest(DistrictId: world.Smouha.Id));
        Assert.Equal(["Origin", "Near", "Mid", "Far", "Borg"], Titles(wholeGovernorate));

        var distances = wholeGovernorate.Data!.Items.Select(i => i.DistanceKm!.Value).ToList();
        Assert.Equal(distances.Order().ToList(), distances);
        Assert.Equal(0.0, distances[0]);
        Assert.InRange(distances[1], 0.1, 1.0);
        Assert.InRange(distances[2], 5.0, 10.0);
        Assert.InRange(distances[3], 10.1, 25.0);
        Assert.InRange(distances[4], 45.0, 60.0);
        Assert.All(distances, d => Assert.Equal(Math.Round(d, 1), d));

        // Without an origin district there is no distance: newest first, radius ignored.
        var noOrigin = await FeedAsync(world, new ListPublicListingsRequest(GovernorateId: world.Alexandria.Id, RadiusKm: 0));
        Assert.Equal(["Borg", "Far", "Mid", "Near", "Origin"], Titles(noOrigin));
        Assert.All(noOrigin.Data!.Items, i => Assert.Null(i.DistanceKm));
    }

    [Fact]
    public async Task Feed_RanksActivePlanWeightAndActiveBoostAboveStandard_ThenDistanceThenNewest()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;

        world.AddListing(world.Individual, world.Smouha, "Standard origin old", createdHoursAgo: 9);
        world.AddListing(world.Individual, world.Smouha, "Standard origin new", createdHoursAgo: 1);
        world.AddListing(world.ProSeller, world.Far, "Pro far", createdHoursAgo: 8);

        var boosted = world.AddListing(world.Individual, world.Mid, "Boosted mid", createdHoursAgo: 7);
        boosted.IsFeatured = true;
        boosted.FeaturedUntil = world.Now.AddDays(3);

        var boostOver = world.AddListing(world.Individual, world.SidiGaber, "Boost over near", createdHoursAgo: 6);
        boostOver.IsFeatured = true;
        boostOver.FeaturedUntil = world.Now.AddMinutes(-1);

        // A seller whose Pro subscription lapsed, and one that is still PendingPayment, rank as standard.
        db.UserSubscriptions.AddRange(
            new UserSubscription
            {
                Id = Guid.NewGuid(),
                UserId = world.Merchant.Id,
                PlanId = world.ProPlan.Id,
                Status = SubscriptionStatuses.Active,
                StartsAt = world.Now.AddDays(-40),
                EndsAt = world.Now.AddDays(-10),
                PaymentMethod = SubscriptionPaymentMethods.Kashier,
            },
            new UserSubscription
            {
                Id = Guid.NewGuid(),
                UserId = world.Merchant.Id,
                PlanId = world.ProPlan.Id,
                Status = SubscriptionStatuses.PendingPayment,
                StartsAt = world.Now.AddDays(-1),
                EndsAt = world.Now.AddDays(29),
                PaymentMethod = SubscriptionPaymentMethods.InstaPay,
            });
        world.AddListing(world.Merchant, world.BorgElArab, "Lapsed plan borg", createdHoursAgo: 5);
        await db.SaveChangesAsync();

        var response = await FeedAsync(world, new ListPublicListingsRequest(DistrictId: world.Smouha.Id));

        Assert.Equal(
            [
                // priority 3 (active boost = highest plan weight, Pro plan), nearest first
                "Boosted mid",
                "Pro far",
                // priority 0, nearest first, newest first inside the same district
                "Standard origin new",
                "Standard origin old",
                "Boost over near",
                "Lapsed plan borg",
            ],
            Titles(response));

        var byTitle = response.Data!.Items.ToDictionary(i => i.Title);
        Assert.True(byTitle["Boosted mid"].IsFeatured);
        Assert.False(byTitle["Boost over near"].IsFeatured);
        Assert.False(byTitle["Pro far"].IsFeatured);
    }

    [Fact]
    public async Task Feed_LowerPlanWeightsRankBetweenProAndStandard()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var homeRefresh = await db.SubscriptionPlans.SingleAsync(p => p.Code == SubscriptionPlanCodes.HomeRefresh);
        db.UserSubscriptions.Add(new UserSubscription
        {
            Id = Guid.NewGuid(),
            UserId = world.Merchant.Id,
            PlanId = homeRefresh.Id,
            Status = SubscriptionStatuses.Active,
            StartsAt = world.Now.AddDays(-1),
            EndsAt = world.Now.AddDays(29),
            PaymentMethod = SubscriptionPaymentMethods.VodafoneCash,
        });
        world.AddListing(world.Individual, world.Smouha, "Standard", createdHoursAgo: 1);
        world.AddListing(world.Merchant, world.Smouha, "Home refresh", createdHoursAgo: 2);
        world.AddListing(world.ProSeller, world.Smouha, "Pro", createdHoursAgo: 3);
        await db.SaveChangesAsync();

        var response = await FeedAsync(world, new ListPublicListingsRequest());
        Assert.Equal(["Pro", "Home refresh", "Standard"], Titles(response));
    }

    [Fact]
    public async Task Feed_AppliesIndividualsOnlyCategoryConditionPriceAndSearchFilters()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;

        world.AddListing(world.Individual, world.Smouha, "Samsung Fridge", 9000m, world.Fridges, ListingConditions.LikeNew);
        world.AddListing(world.Merchant, world.Smouha, "LG Washer", 6000m, world.Washers, ListingConditions.UsedGood);
        world.AddListing(world.Individual, world.Smouha, "Corner Sofa", 3000m, world.Sofas, ListingConditions.NeedsMaintenance, description: "Needs new FABRIC cover");
        world.AddListing(world.Merchant, world.Smouha, "Sealed Fridge", 15000m, world.Fridges, ListingConditions.NewSealed);
        await db.SaveChangesAsync();

        async Task<List<string>> Run(ListPublicListingsRequest request) =>
            Titles(await FeedAsync(world, request)).Order().ToList();

        Assert.Equal(["Corner Sofa", "Samsung Fridge"], await Run(new ListPublicListingsRequest(IndividualsOnly: true)));

        // Parent category includes all of its children; a leaf matches only itself.
        Assert.Equal(["LG Washer", "Samsung Fridge", "Sealed Fridge"], await Run(new ListPublicListingsRequest(CategoryId: world.Appliances.Id)));
        Assert.Equal(["Samsung Fridge", "Sealed Fridge"], await Run(new ListPublicListingsRequest(CategoryId: world.Fridges.Id)));
        Assert.Empty(await Run(new ListPublicListingsRequest(CategoryId: Guid.NewGuid())));

        Assert.Equal(["Samsung Fridge"], await Run(new ListPublicListingsRequest(Condition: ListingConditions.LikeNew)));

        Assert.Equal(["LG Washer", "Samsung Fridge"], await Run(new ListPublicListingsRequest(MinPrice: 6000m, MaxPrice: 9000m)));
        Assert.Equal(["Sealed Fridge"], await Run(new ListPublicListingsRequest(MinPrice: 9000.01m)));
        Assert.Equal(["Corner Sofa"], await Run(new ListPublicListingsRequest(MaxPrice: 3000m)));

        // Search: case-insensitive, title OR description.
        Assert.Equal(["Samsung Fridge", "Sealed Fridge"], await Run(new ListPublicListingsRequest(Search: "  fRiDgE ")));
        Assert.Equal(["Corner Sofa"], await Run(new ListPublicListingsRequest(Search: "fabric")));
        Assert.Empty(await Run(new ListPublicListingsRequest(Search: "microwave")));

        // Filters combine.
        Assert.Equal(["Samsung Fridge"], await Run(new ListPublicListingsRequest(CategoryId: world.Appliances.Id, IndividualsOnly: true, Search: "fridge")));
    }

    [Theory]
    [InlineData(5, null, null, null, null, 1, 20)]
    [InlineData(-1, null, null, null, null, 1, 20)]
    [InlineData(null, "Broken", null, null, null, 1, 20)]
    [InlineData(null, null, -1.0, null, null, 1, 20)]
    [InlineData(null, null, null, -5.0, null, 1, 20)]
    [InlineData(null, null, 900.0, 100.0, null, 1, 20)]
    [InlineData(null, null, null, null, "long", 1, 20)]
    [InlineData(null, null, null, null, null, 0, 20)]
    [InlineData(null, null, null, null, null, 1, 0)]
    [InlineData(null, null, null, null, null, 1, 51)]
    public async Task Feed_InvalidFilters_Return422(
        int? radiusKm,
        string? condition,
        double? minPrice,
        double? maxPrice,
        string? search,
        int page,
        int pageSize)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;

        var response = await FeedAsync(world, new ListPublicListingsRequest(
            DistrictId: world.Smouha.Id,
            RadiusKm: radiusKm,
            Condition: condition,
            MinPrice: (decimal?)minPrice,
            MaxPrice: (decimal?)maxPrice,
            Search: search == "long" ? new string('x', 101) : search,
            Page: page,
            PageSize: pageSize));

        Assert.False(response.Succeeded);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Equal(ApiErrorCodes.ValidationError, response.ErrorCode);
    }

    [Fact]
    public async Task Feed_PagesInRankOrder_AndMapsCardFields()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;

        for (var i = 1; i <= 5; i++)
        {
            world.AddListing(world.Individual, world.Smouha, $"Item {i}", createdHoursAgo: i);
        }

        var withPhotos = world.AddListing(world.Merchant, world.SidiGaber, "Merchant item", 7500m, world.Washers, createdHoursAgo: 0.5);
        withPhotos.IsNegotiable = true;
        withPhotos.HasDelivery = true;
        db.ListingPhotos.AddRange(
            new ListingPhoto { Id = Guid.NewGuid(), ListingId = withPhotos.Id, StorageKey = "k1", Url = "https://cdn/second.jpg", SortOrder = 0 },
            new ListingPhoto { Id = Guid.NewGuid(), ListingId = withPhotos.Id, StorageKey = "k2", Url = "https://cdn/cover.jpg", SortOrder = 1, IsCover = true });
        db.ListingFavorites.Add(new ListingFavorite { UserId = world.Buyer.Id, ListingId = withPhotos.Id, CreatedAt = world.Now, UpdatedAt = world.Now });
        await db.SaveChangesAsync();

        var page1 = await FeedAsync(world, new ListPublicListingsRequest(Page: 1, PageSize: 4));
        var page2 = await FeedAsync(world, new ListPublicListingsRequest(Page: 2, PageSize: 4));
        Assert.Equal(6, page1.Data!.TotalCount);
        Assert.Equal(["Merchant item", "Item 1", "Item 2", "Item 3"], Titles(page1));
        Assert.Equal(["Item 4", "Item 5"], Titles(page2));

        var guestCard = page1.Data.Items[0];
        Assert.Equal(withPhotos.Id, guestCard.Id);
        Assert.Equal(7500m, guestCard.PriceEgp);
        Assert.True(guestCard.IsNegotiable);
        Assert.True(guestCard.HasDelivery);
        Assert.False(guestCard.IsFeatured);
        Assert.Equal(world.Washers.Id, guestCard.CategoryId);
        Assert.Equal("غسالات", guestCard.CategoryNameAr);
        Assert.Equal("Washers", guestCard.CategoryNameEn);
        Assert.Equal(world.Alexandria.Id, guestCard.GovernorateId);
        Assert.Equal(world.SidiGaber.Id, guestCard.DistrictId);
        Assert.Equal("Sidi Gaber", guestCard.DistrictNameEn);
        Assert.Equal("https://cdn/cover.jpg", guestCard.CoverPhotoUrl);
        Assert.Equal("Merchant", guestCard.SellerAccountType);
        Assert.True(guestCard.SellerIsVerifiedMerchant);
        Assert.False(guestCard.IsFavorite);
        Assert.Null(page1.Data.Items[1].CoverPhotoUrl);
        Assert.Equal("Individual", page1.Data.Items[1].SellerAccountType);

        var buyerPage = await FeedAsync(world, new ListPublicListingsRequest(PageSize: 4), new DiscoveryTestUser(world.Buyer.Id));
        Assert.True(buyerPage.Data!.Items[0].IsFavorite);
        Assert.False(buyerPage.Data.Items[1].IsFavorite);
    }

    [Fact]
    public void FeedQueries_TranslateToPostgresSql()
    {
        // No database is contacted: ToQueryString only compiles the LINQ into SQL, which proves the ranking
        // (priority + Haversine distance), the filters and the card projection all run in PostgreSQL.
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseNpgsql("Host=localhost;Database=jadded_model_check")
            .Options;
        using var db = new ApplicationDBContext(options);
        var now = new DateTime(2026, 6, 15, 12, 0, 0, DateTimeKind.Utc);
        var viewer = Guid.NewGuid();

        var filter = new FeedFilter(Guid.NewGuid(), [Guid.NewGuid(), Guid.NewGuid()], Guid.NewGuid(), ListingConditions.UsedGood, 10m, 900m, true, "Fridge");
        var filtered = PublicListingQueries.Filtered(db, now, filter);

        var rankedSql = PublicListingQueries.RankedIds(db, filtered, now, 3, new FeedOrigin(31.2156, 29.9420))
            .Skip(20).Take(20).ToQueryString();
        Assert.Contains("ORDER BY", rankedSql, StringComparison.Ordinal);
        Assert.Contains("asin", rankedSql, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("user_subscriptions", rankedSql, StringComparison.Ordinal);
        Assert.Contains("LIMIT", rankedSql, StringComparison.Ordinal);

        var rankedNoOriginSql = PublicListingQueries.RankedIds(db, PublicListingQueries.Visible(db, now), now, 0, null).ToQueryString();
        Assert.Contains("ORDER BY", rankedNoOriginSql, StringComparison.Ordinal);

        var summarySql = PublicListingQueries.SummaryRows(db, [Guid.NewGuid()], viewer, now).ToQueryString();
        Assert.Contains("listing_favorites", summarySql, StringComparison.Ordinal);
        Assert.Contains("listing_photos", summarySql, StringComparison.Ordinal);

        var favoritesSql = (
            from f in db.ListingFavorites
            join l in PublicListingQueries.Visible(db, now) on f.ListingId equals l.Id
            where f.UserId == viewer
            orderby f.CreatedAt descending
            select f.ListingId).ToQueryString();
        Assert.Contains("listing_favorites", favoritesSql, StringComparison.Ordinal);
    }
}
