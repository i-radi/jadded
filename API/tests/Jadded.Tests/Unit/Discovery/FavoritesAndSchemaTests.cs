using System.Net;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Features.Auth;
using Jadded.Application.Features.Favorites;
using Jadded.Application.Features.Listings;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Subscriptions;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Discovery;

public sealed class FavoritesAndSchemaTests
{
    private static Task<Response<FavoriteStatusDto>> AddAsync(DiscoveryWorld world, Guid userId, Guid listingId) =>
        new AddFavoriteListingHandler(world.Db, new DiscoveryTestUser(userId), world.Clock)
            .Handle(new AddFavoriteListingRequest(listingId), CancellationToken.None);

    private static Task<Response<MediatR.Unit>> RemoveAsync(DiscoveryWorld world, Guid userId, Guid listingId) =>
        new RemoveFavoriteListingHandler(world.Db, new DiscoveryTestUser(userId))
            .Handle(new RemoveFavoriteListingRequest(listingId), CancellationToken.None);

    private static Task<Response<PagedResult<PublicListingSummaryDto>>> ListAsync(DiscoveryWorld world, Guid userId, int page = 1, int pageSize = 20) =>
        new ListFavoriteListingsHandler(world.Db, new DiscoveryTestUser(userId), Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.PaidSettings(), world.Clock)
            .Handle(new ListFavoriteListingsRequest(page, pageSize), CancellationToken.None);

    [Fact]
    public async Task Favorites_AddAndRemoveAreIdempotent()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = world.AddListing(world.Individual, world.Smouha, "Fridge");
        var hidden = world.AddListing(world.Individual, world.Smouha, "Pending");
        hidden.Status = ListingStatuses.PendingReview;
        await db.SaveChangesAsync();

        var first = await AddAsync(world, world.Buyer.Id, listing.Id);
        var second = await AddAsync(world, world.Buyer.Id, listing.Id);
        foreach (var response in new[] { first, second })
        {
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Equal(listing.Id, response.Data!.ListingId);
            Assert.True(response.Data.IsFavorite);
        }

        Assert.Equal(1, await db.ListingFavorites.CountAsync());

        // Not publicly visible / unknown -> 404 LISTING_NOT_FOUND, nothing stored.
        foreach (var id in new[] { hidden.Id, Guid.NewGuid() })
        {
            var notFound = await AddAsync(world, world.Buyer.Id, id);
            Assert.Equal(HttpStatusCode.NotFound, notFound.StatusCode);
            Assert.Equal(ApiErrorCodes.ListingNotFound, notFound.ErrorCode);
        }

        Assert.Equal(1, await db.ListingFavorites.CountAsync());

        // Remove is a physical delete and stays 204 when repeated or when nothing was saved.
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(world, world.Buyer.Id, listing.Id)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(world, world.Buyer.Id, listing.Id)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(world, world.Buyer.Id, Guid.NewGuid())).StatusCode);
        Assert.Equal(0, await db.ListingFavorites.IgnoreQueryFilters().CountAsync());

        // Can be saved again after removal.
        Assert.True((await AddAsync(world, world.Buyer.Id, listing.Id)).Succeeded);
        Assert.Equal(1, await db.ListingFavorites.CountAsync());
    }

    [Fact]
    public async Task Favorites_ListIsPerUser_NewestFavoriteFirst_OnlyStillVisibleListings()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var a = world.AddListing(world.Individual, world.Smouha, "A");
        var b = world.AddListing(world.Merchant, world.SidiGaber, "B");
        var c = world.AddListing(world.Individual, world.Mid, "C");
        var laterSold = world.AddListing(world.Individual, world.Smouha, "Later sold");
        await db.SaveChangesAsync();

        await AddAsync(world, world.Buyer.Id, a.Id);
        world.Clock.Advance(TimeSpan.FromMinutes(1));
        await AddAsync(world, world.Buyer.Id, laterSold.Id);
        world.Clock.Advance(TimeSpan.FromMinutes(1));
        await AddAsync(world, world.Buyer.Id, b.Id);
        world.Clock.Advance(TimeSpan.FromMinutes(1));
        await AddAsync(world, world.Buyer.Id, c.Id);
        await AddAsync(world, world.ProSeller.Id, a.Id);

        laterSold.Status = ListingStatuses.Sold;
        await db.SaveChangesAsync();

        var list = await ListAsync(world, world.Buyer.Id);
        Assert.True(list.Succeeded);
        Assert.Equal(3, list.Data!.TotalCount);
        Assert.Equal(["C", "B", "A"], list.Data.Items.Select(i => i.Title).ToList());
        Assert.All(list.Data.Items, i =>
        {
            Assert.True(i.IsFavorite);
            Assert.Null(i.DistanceKm);
        });
        Assert.Equal("Merchant", list.Data.Items[1].SellerAccountType);

        var page2 = await ListAsync(world, world.Buyer.Id, page: 2, pageSize: 2);
        Assert.Equal(["A"], page2.Data!.Items.Select(i => i.Title).ToList());
        Assert.Equal(3, page2.Data.TotalCount);

        var other = await ListAsync(world, world.ProSeller.Id);
        Assert.Equal(["A"], other.Data!.Items.Select(i => i.Title).ToList());

        Assert.Empty((await ListAsync(world, world.Merchant.Id)).Data!.Items);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await ListAsync(world, world.Buyer.Id, pageSize: 51)).StatusCode);
    }

    [Fact]
    public async Task DeleteMyAccount_RemovesTheUsersFavoritesOnly()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = world.AddListing(world.Individual, world.Smouha, "Fridge");
        var other = world.AddListing(world.Merchant, world.Smouha, "Washer");
        await db.SaveChangesAsync();
        await AddAsync(world, world.Buyer.Id, listing.Id);
        await AddAsync(world, world.Buyer.Id, other.Id);
        await AddAsync(world, world.ProSeller.Id, listing.Id);

        var response = await new DeleteMyAccountHandler(db, new DiscoveryTestUser(world.Buyer.Id), new NoOpTokenState(), new Jadded.Tests.Unit.Subscriptions.FakeFileStorage(), world.Clock, Microsoft.Extensions.Logging.Abstractions.NullLogger<DeleteMyAccountHandler>.Instance)
            .Handle(new DeleteMyAccountRequest(), CancellationToken.None);
        Assert.True(response.Succeeded);

        var remaining = await db.ListingFavorites.IgnoreQueryFilters().ToListAsync();
        Assert.Single(remaining);
        Assert.Equal(world.ProSeller.Id, remaining[0].UserId);
    }

    [Fact]
    public void Migration0010_AddsCountersFavoritesAndSeedsTheFourPlans()
    {
        var path = FindRepoFile("db", "migrations", "0010_discovery_favorites_and_subscription_plans.sql");
        Assert.True(File.Exists(path), $"Expected migration at {path}");
        var sql = File.ReadAllText(path);

        foreach (var column in new[] { "featured_until", "view_count", "phone_click_count", "whatsapp_click_count" })
        {
            Assert.Contains($"ADD COLUMN IF NOT EXISTS {column}", sql, StringComparison.Ordinal);
        }

        Assert.Contains("CREATE TABLE IF NOT EXISTS public.listing_favorites", sql, StringComparison.Ordinal);
        Assert.Contains("PRIMARY KEY (user_id, listing_id)", sql, StringComparison.Ordinal);
        Assert.Contains("ON public.listing_favorites (user_id, created_at DESC)", sql, StringComparison.Ordinal);
        Assert.Contains("CREATE TABLE IF NOT EXISTS public.subscription_plans", sql, StringComparison.Ordinal);
        Assert.Contains("CREATE TABLE IF NOT EXISTS public.user_subscriptions", sql, StringComparison.Ordinal);
        Assert.Contains("ON public.user_subscriptions (user_id, status, ends_at)", sql, StringComparison.Ordinal);
        Assert.Contains("ON CONFLICT DO NOTHING", sql, StringComparison.Ordinal);

        foreach (var code in SubscriptionPlanCodes.All)
        {
            Assert.Contains($"'{code}'", sql, StringComparison.Ordinal);
        }

        foreach (var name in new[] { "بداية", "توضيب", "عِزال", "سوبر بيت" })
        {
            Assert.Contains(name, sql, StringComparison.Ordinal);
        }

        foreach (var status in SubscriptionStatuses.All.Concat(SubscriptionPaymentMethods.All))
        {
            Assert.Contains($"'{status}'", sql, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void Model_MapsSprint6TablesAndColumns()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseNpgsql("Host=localhost;Database=jadded_model_check")
            .Options;
        using var db = new ApplicationDBContext(options);

        var listing = db.Model.FindEntityType(typeof(Listing))!;
        Assert.Equal("whatsapp_click_count", listing.FindProperty(nameof(Listing.WhatsAppClickCount))!.GetColumnName());
        Assert.Equal("phone_click_count", listing.FindProperty(nameof(Listing.PhoneClickCount))!.GetColumnName());
        Assert.Equal("view_count", listing.FindProperty(nameof(Listing.ViewCount))!.GetColumnName());
        Assert.Equal("featured_until", listing.FindProperty(nameof(Listing.FeaturedUntil))!.GetColumnName());

        var favorite = db.Model.FindEntityType(typeof(ListingFavorite))!;
        Assert.Equal("listing_favorites", favorite.GetTableName());
        Assert.Equal(["user_id", "listing_id"], favorite.FindPrimaryKey()!.Properties.Select(p => p.GetColumnName()).ToList());
        Assert.True(typeof(IEphemeralEntity).IsAssignableFrom(typeof(ListingFavorite)));

        Assert.Equal("subscription_plans", db.Model.FindEntityType(typeof(SubscriptionPlan))!.GetTableName());
        Assert.Equal("user_subscriptions", db.Model.FindEntityType(typeof(UserSubscription))!.GetTableName());
    }

    private static string FindRepoFile(params string[] segments)
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(new[] { dir.FullName }.Concat(segments).ToArray());
            if (File.Exists(candidate))
            {
                return candidate;
            }

            dir = dir.Parent;
        }

        return Path.Combine(segments);
    }

    private sealed class NoOpTokenState : IAccessTokenStateCheck
    {
        public Task<AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(AccessTokenState.Active);
        public Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(true);
        public void InvalidateUser(Guid userId) { }
    }
}
