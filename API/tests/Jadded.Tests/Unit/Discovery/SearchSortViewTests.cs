using System.Net;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Domain.Commons;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Seo;
using Jadded.BackgroundJobs;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Persistence;
using Jadded.Tests.Unit.Security;
using Jadded.Tests.Unit.Subscriptions;

namespace Jadded.Tests.Unit.Discovery;

public sealed class SearchSortViewTests
{
    [Fact]
    public void Normalize_MatchesTheCorpus()
    {
        foreach (var (input, expected) in SearchCorpus.Cases)
        {
            Assert.Equal(expected, ArabicSearchText.Normalize(input));
        }
    }

    [Theory]
    [InlineData("الغسالة", "غساله")]
    [InlineData("والتلاجة", "ثلاجه")]
    [InlineData("بالثلاجة", "ثلاجه")]
    [InlineData("الى", "الي")] // Fewer than three letters would remain.
    [InlineData("a b c d e f g h", "a b c d e f")]
    [InlineData(" ـ ", "")]
    public void QueryWords_DropArticles_AndStopAtSix(string search, string expected) =>
        Assert.Equal(expected, string.Join(' ', ArabicSearchText.QueryWords(search)));

    [Theory]
    [InlineData("غساله", "غسالة أطباق")]
    [InlineData("تلاجة", "ثلاجه توشيبا")]
    [InlineData("ثلاجة", "تلاجة")]
    [InlineData("اريكه", "أريكة")]
    [InlineData("كنبه علي", "كَنَبَة على شكل L")]
    [InlineData("الغساله", "غسالة")]
    public async Task Search_FindsColloquialAndDiacriticVariants(string search, string title)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.AddListing(world.Individual, world.Smouha, title, 100m, world.Sofas);
        world.AddListing(world.Individual, world.Smouha, "Chair", 100m, world.Sofas);
        await db.SaveChangesAsync();

        Assert.Equal([title], await TitlesAsync(world, new ListPublicListingsRequest(Search: search)));
    }

    [Fact]
    public async Task Search_CoversBrandAndCategoryNames_NeedsEveryWord_AndTreatsWildcardsAsText()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var washer = world.AddListing(world.Individual, world.Smouha, "Nice one", 100m, world.Washers);
        washer.AttributesJson = "{\"brand\":\"Bosch\"}";
        world.AddListing(world.Individual, world.Smouha, "Offer 50% off", 100m, world.Sofas);
        await db.SaveChangesAsync();

        Assert.Equal(["Nice one"], await TitlesAsync(world, new ListPublicListingsRequest(Search: "bosch")));
        Assert.Equal(["Nice one"], await TitlesAsync(world, new ListPublicListingsRequest(Search: "washers appliances")));
        Assert.Empty(await TitlesAsync(world, new ListPublicListingsRequest(Search: "bosch sofas")));
        Assert.Equal(["Offer 50% off"], await TitlesAsync(world, new ListPublicListingsRequest(Search: "%")));
        Assert.Equal(2, (await TitlesAsync(world, new ListPublicListingsRequest(Search: "ـ"))).Count);
    }

    [Theory]
    [InlineData("newest", "B-merchant,A-individual,C-cheap")]
    [InlineData("price_asc", "C-cheap,A-individual,B-merchant")]
    [InlineData("price_desc", "A-individual,B-merchant,C-cheap")]
    [InlineData("nearest", "A-individual,C-cheap,B-merchant")]
    [InlineData(null, "A-individual,C-cheap,B-merchant")]
    public async Task Sort_IsPure_WithIndividualsFirstOnlyBetweenEquals(string? sort, string expected)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.AddListing(world.Individual, world.Smouha, "A-individual", 500m, world.Sofas, createdHoursAgo: 2);
        world.AddListing(world.Merchant, world.Smouha, "B-merchant", 500m, world.Sofas, createdHoursAgo: 1);
        world.AddListing(world.Individual, world.Far, "C-cheap", 100m, world.Sofas, createdHoursAgo: 3);
        world.AddListing(world.ProSeller, world.Smouha, "Blocked", 1m, world.Sofas);
        db.UserBlocks.Add(new UserBlock { BlockerId = world.Buyer.Id, BlockedId = world.ProSeller.Id, CreatedAt = world.Now });
        await db.SaveChangesAsync();

        var titles = await TitlesAsync(world, new ListPublicListingsRequest(Sort: sort), new DiscoveryTestUser(world.Buyer.Id));

        Assert.Equal(expected.Split(','), titles);
    }

    [Fact]
    public async Task Sort_UnknownValue_Is422()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;

        var response = await Feed(world, new ListPublicListingsRequest(Sort: "cheapest"), DiscoveryTestUser.Guest);

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Equal(ApiErrorCodes.ValidationError, response.ErrorCode);
    }

    [Fact]
    public async Task Views_CountOncePerVisitorPer24Hours_AndSkipOwnerAdminAndCrawlers()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = world.AddListing(world.Merchant, world.Smouha, "Washer", 100m, world.Washers);
        await db.SaveChangesAsync();

        async Task<int> Open(ICurrentUser user, string? agent = DetailHandlers.Browser) =>
            (await DetailHandlers.Create(db, user, world.Clock, agent)
                .Handle(new GetPublicListingRequest(listing.Id), CancellationToken.None)).Data!.ViewCount;

        var first = new TestUser(Guid.Empty, "197.0.0.1", string.Empty);
        var second = new TestUser(Guid.Empty, "197.0.0.2", string.Empty);

        Assert.Equal(1, await Open(first));
        Assert.Equal(1, await Open(first));
        Assert.Equal(2, await Open(second));
        Assert.Equal(3, await Open(first, "another phone"));
        Assert.Equal(3, await Open(second, "Googlebot/2.1"));
        Assert.Equal(3, await Open(second, "WhatsApp/2.23"));
        Assert.Equal(3, await Open(second, "curl/8.0"));
        Assert.Equal(3, await Open(second, "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bot.htm)"));
        Assert.Equal(3, await Open(second, agent: null));
        Assert.Equal(3, await Open(new TestUser(Guid.NewGuid(), "197.0.0.9", UserRoles.Admin)));
        Assert.Equal(3, await Open(new DiscoveryTestUser(world.Merchant.Id)));

        // Signed in: the account is the visitor, whatever the address.
        Assert.Equal(4, await Open(new TestUser(world.Buyer.Id, "197.0.0.3", string.Empty)));
        Assert.Equal(4, await Open(new TestUser(world.Buyer.Id, "41.0.0.4", string.Empty)));

        // 12:00 to 23:00, then over midnight where the salt changes: still the same day of views.
        world.Clock.Advance(TimeSpan.FromHours(13));
        Assert.Equal(4, await Open(first));

        world.Clock.Advance(TimeSpan.FromHours(12));
        Assert.Equal(5, await Open(first));
        Assert.Equal(6, await Open(new TestUser(world.Buyer.Id, "197.0.0.3", string.Empty)));

        // A phone model with "bot" in its name is still a visitor.
        Assert.Equal(7, await Open(second, "Mozilla/5.0 (Linux; Android 13; CUBOT NOTE 30) Mobile Safari/537.36 Cubot/1"));

        Assert.All(db.ListingViewMarks.AsNoTracking().ToList(), mark => Assert.Matches("^[0-9a-f]{64}$", mark.ViewerHash));
        Assert.Equal(2, await db.ViewSalts.CountAsync());
    }

    [Fact]
    public async Task Purge_DropsMarksOlderThanADay_AndSaltsOlderThanTwo()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var today = DateOnly.FromDateTime(world.Now);
        db.ListingViewMarks.AddRange(
            new ListingViewMark { ListingId = Guid.NewGuid(), ViewerHash = "old", ViewedAt = world.Now.AddHours(-25) },
            new ListingViewMark { ListingId = Guid.NewGuid(), ViewerHash = "new", ViewedAt = world.Now.AddHours(-23) });
        db.ViewSalts.AddRange(
            new ViewSalt { Day = today.AddDays(-3), Salt = [1] },
            new ViewSalt { Day = today.AddDays(-1), Salt = [2] });
        await db.SaveChangesAsync();

        await ViewMarkPurger.PurgeAsync(db, new EfPersistenceOperations(db), world.Clock);

        Assert.Equal("new", (await db.ListingViewMarks.AsNoTracking().SingleAsync()).ViewerHash);
        Assert.Equal(today.AddDays(-1), (await db.ViewSalts.AsNoTracking().SingleAsync()).Day);
    }

    [Fact]
    public async Task LandingCounts_WithoutADistrict_CoverOnlyTheDefaultGovernorate()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.Washers.Slug = "washers";
        world.Sofas.Slug = "sofas";
        world.AddListing(world.Individual, world.Smouha, "In Alexandria", 100m, world.Washers);
        world.AddListing(world.Individual, world.Maadi, "In Cairo", 100m, world.Washers);
        world.AddListing(world.Individual, world.Maadi, "Only in Cairo", 100m, world.Sofas);
        await db.SaveChangesAsync();

        var landing = (await new GetSeoLandingHandler(db, world.Clock).Handle(new GetSeoLandingRequest(), CancellationToken.None)).Data!;
        var resolve = new ResolveSeoSlugsHandler(db, world.Clock);

        Assert.Equal(1, landing.Categories.Single(c => c.Slug == "washers").Count);
        Assert.DoesNotContain(landing.Categories, c => c.Slug == "sofas");
        Assert.Contains(landing.Districts, d => d.Slug == world.Maadi.Slug && d.Count == 2);
        Assert.Equal(1, (await resolve.Handle(new ResolveSeoSlugsRequest("washers", null), CancellationToken.None)).Data!.Count);
        Assert.Equal(0, (await resolve.Handle(new ResolveSeoSlugsRequest("sofas", null), CancellationToken.None)).Data!.Count);
        Assert.Equal(1, (await resolve.Handle(new ResolveSeoSlugsRequest("sofas", world.Maadi.Slug), CancellationToken.None)).Data!.Count);
        Assert.Equal(
            ["In Alexandria"],
            await TitlesAsync(world, new ListPublicListingsRequest(CategoryId: world.Washers.Id)));
    }

    private static Task<Response<PagedResult<PublicListingSummaryDto>>> Feed(
        DiscoveryWorld world,
        ListPublicListingsRequest request,
        ICurrentUser user) =>
        new ListPublicListingsHandler(world.Db, user, new FakeAppSettingsStore(), world.Clock)
            .Handle(request, CancellationToken.None);

    private static async Task<IReadOnlyList<string>> TitlesAsync(
        DiscoveryWorld world,
        ListPublicListingsRequest request,
        ICurrentUser? user = null) =>
        [.. (await Feed(world, request, user ?? DiscoveryTestUser.Guest)).Data!.Items.Select(i => i.Title)];
}
