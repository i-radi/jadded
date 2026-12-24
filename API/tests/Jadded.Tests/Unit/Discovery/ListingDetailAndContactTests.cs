using System.Net;
using System.Reflection;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Jadded.Api.Controllers;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Persistence;

namespace Jadded.Tests.Unit.Discovery;

public sealed class ListingDetailAndContactTests
{
    private static readonly JsonSerializerOptions WebJson = new(JsonSerializerDefaults.Web);

    private static Task<Response<PublicListingDetailDto>> DetailAsync(DiscoveryWorld world, Guid listingId, ICurrentUser user) =>
        new GetPublicListingHandler(world.Db, user, new EfPersistenceOperations(world.Db), Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.PaidSettings(), world.Clock)
            .Handle(new GetPublicListingRequest(listingId), CancellationToken.None);

    private static Task<Response<ListingContactDto>> RevealAsync(
        DiscoveryWorld world,
        Guid listingId,
        string? channel,
        ICurrentUser user,
        string baseUrl = "https://jadded.example") =>
        new RevealListingContactHandler(
                world.Db,
                user,
                new EfPersistenceOperations(world.Db),
                Options.Create(new PublicWebOptions { BaseUrl = baseUrl }),
                world.Clock)
            .Handle(new RevealListingContactRequest(listingId, channel), CancellationToken.None);

    [Fact]
    public async Task Detail_ReturnsBuyerViewWithoutPhone_AndCountsViewsForEveryoneExceptTheSeller()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = world.AddListing(world.Merchant, world.Smouha, "Bosch Washer", 8200m, world.Washers, ListingConditions.NeedsMaintenance);
        listing.DefectDescription = "Drum bearing is noisy";
        listing.AttributesJson = "{\"brand\":\"Bosch\"}";
        listing.IsFeatured = true;
        listing.FeaturedUntil = world.Now.AddDays(2);
        db.ListingPhotos.AddRange(
            new ListingPhoto { Id = Guid.NewGuid(), ListingId = listing.Id, StorageKey = "k2", Url = "https://cdn/2.jpg", SortOrder = 1 },
            new ListingPhoto { Id = Guid.NewGuid(), ListingId = listing.Id, StorageKey = "k1", Url = "https://cdn/1.jpg", SortOrder = 0, IsCover = true });
        db.ListingFavorites.Add(new ListingFavorite { UserId = world.Buyer.Id, ListingId = listing.Id, CreatedAt = world.Now, UpdatedAt = world.Now });
        await db.SaveChangesAsync();

        // Guest open -> +1
        var guest = await DetailAsync(world, listing.Id, DiscoveryTestUser.Guest);
        Assert.True(guest.Succeeded);
        var dto = guest.Data!;
        Assert.Equal(1, dto.ViewCount);
        Assert.False(dto.IsOwner);
        Assert.False(dto.IsFavorite);
        Assert.Equal("Bosch Washer", dto.Title);
        Assert.Equal(8200m, dto.PriceEgp);
        Assert.Equal(ListingConditions.NeedsMaintenance, dto.Condition);
        Assert.Equal("Drum bearing is noisy", dto.DefectDescription);
        Assert.Equal("{\"brand\":\"Bosch\"}", dto.AttributesJson);
        Assert.True(dto.IsFeatured);
        Assert.Equal("Washers", dto.CategoryNameEn);
        Assert.Equal("Alexandria", dto.GovernorateNameEn);
        Assert.Equal("Smouha", dto.DistrictNameEn);
        Assert.Equal(["https://cdn/1.jpg", "https://cdn/2.jpg"], dto.Photos.Select(p => p.Url).ToList());
        Assert.True(dto.Photos[0].IsCover);
        Assert.Equal(world.Merchant.Id, dto.Seller.Id);
        Assert.Equal("Merchant Seller", dto.Seller.DisplayName);
        Assert.Equal("Merchant", dto.Seller.AccountType);
        Assert.Equal("Smouha Showroom", dto.Seller.ShowroomName);
        Assert.True(dto.Seller.IsVerifiedMerchant);
        Assert.Equal(world.Merchant.CreatedAt, dto.Seller.MemberSince);
        Assert.NotNull(dto.ApprovedAt);

        // The payload must never expose the seller's phone number in any field.
        var json = JsonSerializer.Serialize(dto, WebJson);
        Assert.DoesNotContain("phone", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("1022222222", json, StringComparison.Ordinal);

        // Signed-in buyer open -> +1 again (no dedupe), and their favorite shows.
        var buyer = await DetailAsync(world, listing.Id, new DiscoveryTestUser(world.Buyer.Id));
        Assert.Equal(2, buyer.Data!.ViewCount);
        Assert.True(buyer.Data.IsFavorite);
        var buyerAgain = await DetailAsync(world, listing.Id, new DiscoveryTestUser(world.Buyer.Id));
        Assert.Equal(3, buyerAgain.Data!.ViewCount);

        // The seller opening their own listing does not count.
        var owner = await DetailAsync(world, listing.Id, new DiscoveryTestUser(world.Merchant.Id));
        Assert.True(owner.Data!.IsOwner);
        Assert.Equal(3, owner.Data.ViewCount);
        Assert.Equal(3, (await db.Listings.AsNoTracking().SingleAsync(l => l.Id == listing.Id)).ViewCount);
    }

    [Fact]
    public async Task Detail_NotPubliclyVisible_Is404_EvenForTheOwner_AndDoesNotCount()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var pending = world.AddListing(world.Individual, world.Smouha, "Pending");
        pending.Status = ListingStatuses.PendingReview;
        var expired = world.AddListing(world.Individual, world.Smouha, "Expired");
        expired.ExpiresAt = world.Now.AddSeconds(-1);
        var bannedSeller = world.AddListing(world.BannedSeller, world.Smouha, "Banned");
        await db.SaveChangesAsync();

        foreach (var (id, user) in new (Guid, ICurrentUser)[]
                 {
                     (pending.Id, DiscoveryTestUser.Guest),
                     (pending.Id, new DiscoveryTestUser(world.Individual.Id)),
                     (expired.Id, new DiscoveryTestUser(world.Buyer.Id)),
                     (bannedSeller.Id, DiscoveryTestUser.Guest),
                     (Guid.NewGuid(), DiscoveryTestUser.Guest),
                 })
        {
            var response = await DetailAsync(world, id, user);
            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
            Assert.Equal(ApiErrorCodes.ListingNotFound, response.ErrorCode);
        }

        Assert.All(await db.Listings.AsNoTracking().ToListAsync(), l => Assert.Equal(0, l.ViewCount));
    }

    [Fact]
    public async Task ContactReveal_Guest_Is401ContactAuthRequired_AndCountsNothing()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = world.AddListing(world.Individual, world.Smouha, "Fridge");
        await db.SaveChangesAsync();

        foreach (var channel in new[] { "phone", "whatsapp", "bogus", null })
        {
            var response = await RevealAsync(world, listing.Id, channel, DiscoveryTestUser.Guest);
            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
            Assert.Equal("CONTACT_AUTH_REQUIRED", response.ErrorCode);
            Assert.Null(response.Data);
        }

        var stored = await db.Listings.AsNoTracking().SingleAsync();
        Assert.Equal(0, stored.PhoneClickCount);
        Assert.Equal(0, stored.WhatsAppClickCount);
    }

    [Fact]
    public async Task ContactReveal_CountsPerChannel_ReturnsInternationalPhoneAndWaMeUrl_SkipsSellerSelfReveal()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;

        // Merchant's phone is stored in local form (01022222222) and must come back as +20...
        var listing = world.AddListing(world.Merchant, world.Smouha, "ثلاجة توشيبا 16 قدم & more");
        await db.SaveChangesAsync();
        var buyer = new DiscoveryTestUser(world.Buyer.Id);

        var phone = await RevealAsync(world, listing.Id, "phone", buyer, "https://jadded.example/");
        Assert.True(phone.Succeeded);
        Assert.Equal("phone", phone.Data!.Channel);
        Assert.Equal("+201022222222", phone.Data.PhoneNumber);

        var expectedText = $"مرحباً، شفت إعلانك على جَدِّد: {listing.Title}\nhttps://jadded.example/listings/{listing.Id}";
        var expectedUrl = $"https://wa.me/201022222222?text={Uri.EscapeDataString(expectedText)}";
        Assert.Equal(expectedUrl, phone.Data.WhatsAppUrl);
        Assert.Matches(@"^https://wa\.me/20\d{10}\?text=[^\s&#]+$", phone.Data.WhatsAppUrl);
        Assert.Equal(expectedText, Uri.UnescapeDataString(phone.Data.WhatsAppUrl.Split("?text=")[1]));

        var whatsapp1 = await RevealAsync(world, listing.Id, "whatsapp", buyer);
        var whatsapp2 = await RevealAsync(world, listing.Id, "whatsapp", buyer);
        Assert.Equal("whatsapp", whatsapp1.Data!.Channel);
        Assert.Equal("+201022222222", whatsapp2.Data!.PhoneNumber);
        Assert.StartsWith("https://wa.me/201022222222?text=", whatsapp2.Data.WhatsAppUrl, StringComparison.Ordinal);

        // Seller revealing their own listing still gets the data but increments nothing.
        var self = await RevealAsync(world, listing.Id, "phone", new DiscoveryTestUser(world.Merchant.Id));
        Assert.True(self.Succeeded);

        var stored = await db.Listings.AsNoTracking().SingleAsync();
        Assert.Equal(1, stored.PhoneClickCount);
        Assert.Equal(2, stored.WhatsAppClickCount);
        Assert.Equal(0, stored.ViewCount);
    }

    [Fact]
    public async Task ContactReveal_InvalidChannel422_Hidden404_NoPhone409()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = world.AddListing(world.Individual, world.Smouha, "Fridge");
        var hidden = world.AddListing(world.Individual, world.Smouha, "Sold fridge");
        hidden.Status = ListingStatuses.Sold;
        world.ProSeller.PhoneNumber = null;
        var noPhone = world.AddListing(world.ProSeller, world.Smouha, "No phone");
        await db.SaveChangesAsync();
        var buyer = new DiscoveryTestUser(world.Buyer.Id);

        foreach (var channel in new[] { "sms", "Phone", "WHATSAPP", "", null })
        {
            var invalid = await RevealAsync(world, listing.Id, channel, buyer);
            Assert.Equal(HttpStatusCode.UnprocessableEntity, invalid.StatusCode);
        }

        var notVisible = await RevealAsync(world, hidden.Id, "phone", buyer);
        Assert.Equal(HttpStatusCode.NotFound, notVisible.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingNotFound, notVisible.ErrorCode);

        var missing = await RevealAsync(world, Guid.NewGuid(), "whatsapp", buyer);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);

        var unavailable = await RevealAsync(world, noPhone.Id, "whatsapp", buyer);
        Assert.Equal(HttpStatusCode.Conflict, unavailable.StatusCode);
        Assert.Equal("SELLER_CONTACT_UNAVAILABLE", unavailable.ErrorCode);

        Assert.All(await db.Listings.AsNoTracking().ToListAsync(), l =>
        {
            Assert.Equal(0, l.PhoneClickCount);
            Assert.Equal(0, l.WhatsAppClickCount);
        });
    }

    [Fact]
    public void ListingsController_ExposesPublicEndpointsAnonymously_AndRateLimitsContactReveal()
    {
        var controller = typeof(ListingsController);
        Assert.NotNull(controller.GetCustomAttribute<AuthorizeAttribute>());

        foreach (var name in new[] { nameof(ListingsController.ListPublic), nameof(ListingsController.GetPublic), nameof(ListingsController.RevealContact) })
        {
            Assert.NotNull(controller.GetMethod(name)?.GetCustomAttribute<AllowAnonymousAttribute>());
        }

        // Seller-only endpoints stay protected by the class-level [Authorize].
        foreach (var name in new[] { nameof(ListingsController.ListMine), nameof(ListingsController.GetManaged), nameof(ListingsController.Create) })
        {
            Assert.Null(controller.GetMethod(name)?.GetCustomAttribute<AllowAnonymousAttribute>());
        }

        var limiter = controller.GetMethod(nameof(ListingsController.RevealContact))?.GetCustomAttribute<EnableRateLimitingAttribute>();
        Assert.Equal("contact-reveal", limiter?.PolicyName);
        Assert.Equal("contact-reveal", RateLimitingSetup.ContactRevealPolicy);
        Assert.Equal(30, new RateLimitOptions().ContactRevealPermitsPerHour);

        var favorites = typeof(FavoritesController);
        Assert.NotNull(favorites.GetCustomAttribute<AuthorizeAttribute>());
        Assert.DoesNotContain(favorites.GetMethods(), m => m.GetCustomAttribute<AllowAnonymousAttribute>() is not null);
    }
}
