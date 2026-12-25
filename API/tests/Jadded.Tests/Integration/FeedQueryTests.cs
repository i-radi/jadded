using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Geo;
using Jadded.Domain.Listings;
using Jadded.Domain.Subscriptions;
using Jadded.Domain.Users;

namespace Jadded.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class FeedQueryTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    private static readonly decimal[] Offsets = [0m, 0.045m, 0.18m, 0.36m];

    [PostgresFact]
    public async Task Proximity_IsOrderedByTheDatabase_AndBlockedSellersDisappear()
    {
        using var client = fixture.Factory.CreateClient();
        var viewer = await fixture.Factory.RegisterAsync(client, "viewer@jadded.test", "01533330000");
        var now = DateTime.UtcNow;

        await using var scope = fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();

        var governorate = new Governorate { Id = Guid.NewGuid(), NameAr = "اختبار", NameEn = "Test", Slug = "it-gov", Latitude = 31, Longitude = 29, IsActive = true };
        db.Governorates.Add(governorate);

        // One degree of latitude is about 111 km.
        var districts = Offsets.Select((offset, i) => new District
        {
            Id = Guid.NewGuid(), GovernorateId = governorate.Id, NameAr = $"حي {i}", NameEn = $"D{i}", Slug = $"it-d{i}",
            Latitude = 31m + offset, Longitude = 29m, IsActive = true,
        }).ToList();
        db.Districts.AddRange(districts);

        var individual = Seller("individual", UserAccountTypes.Individual, "+201533330001");
        var merchant = Seller("merchant", UserAccountTypes.Merchant, "+201533330002");
        db.Users.AddRange(individual, merchant);
        var categoryId = await db.Categories.Select(c => c.Id).FirstAsync();

        // Inserted farthest first and merchants newest, so neither insertion order nor age gives the answer.
        var mine = new List<(int District, bool Merchant, Guid Id)>();
        for (var district = 3; district >= 0; district--)
        {
            foreach (var seller in new[] { individual, merchant })
            {
                var listing = new Listing
                {
                    Id = Guid.NewGuid(), SellerId = seller.Id, CategoryId = categoryId, GovernorateId = governorate.Id,
                    DistrictId = districts[district].Id, Title = "Chair", Description = "A chair", PriceEgp = 100,
                    Status = ListingStatuses.Approved, ExpiresAt = now.AddDays(10),
                    CreatedAt = now.AddMinutes(seller == merchant ? -1 : -60),
                };
                db.Listings.Add(listing);
                mine.Add((district, seller == merchant, listing.Id));
            }
        }

        var planId = await db.SubscriptionPlans.Where(p => p.Code == "full_move").Select(p => p.Id).FirstAsync();
        db.UserSubscriptions.Add(new UserSubscription
        {
            Id = Guid.NewGuid(), UserId = merchant.Id, PlanId = planId, Status = SubscriptionStatuses.Active,
            StartsAt = now.AddDays(-1), EndsAt = now.AddDays(20),
        });
        await db.SaveChangesAsync();

        var origin = new FeedOrigin((double)districts[0].Latitude, (double)districts[0].Longitude, districts[0].Id);
        var listings = PublicListingQueries.Filtered(db, now, new FeedFilter(governorate.Id, null, null, null, null, null, false, null));

        var free = await PublicListingQueries.FreeLaunchRankedIds(db, listings, origin).ToListAsync();
        var paid = await PublicListingQueries.RankedIds(db, listings, now, 3, origin).ToListAsync();

        // Same district, up to 10 km, up to 25 km, beyond; individuals first inside each.
        Assert.Equal(mine.OrderBy(x => x.District).ThenBy(x => x.Merchant).Select(x => x.Id), free);
        // With paid plans the subscriber outranks distance.
        Assert.Equal(mine.OrderByDescending(x => x.Merchant).ThenBy(x => x.District).Select(x => x.Id), paid);

        var url = $"/api/listings?districtId={districts[0].Id}&pageSize=50";
        Assert.Equal(8, await TotalAsync(client, url, viewer.AccessToken));

        db.UserBlocks.Add(new UserBlock { BlockerId = viewer.UserId, BlockedId = merchant.Id });
        await db.SaveChangesAsync();

        Assert.Equal(4, await TotalAsync(client, url, viewer.AccessToken));
        Assert.Equal(8, await TotalAsync(client, url, null));
        Assert.Equal(2, await TotalAsync(client, url + "&radiusKm=0&search=chair", null));
    }

    private static async Task<int> TotalAsync(HttpClient client, string url, string? token)
    {
        using var response = await PostgresApiFactory.GetAsync(client, url, token);
        return (await PostgresApiFactory.DataAsync(response)).GetProperty("totalCount").GetInt32();
    }

    private static User Seller(string name, string accountType, string phone) => new()
    {
        Id = Guid.NewGuid(), FullName = name, Email = $"{name}@jadded.test", PhoneNumber = phone, Role = UserRoles.User,
        AccountType = accountType, IsActive = true, IsEmailVerified = true,
    };
}
