using System.Net.Http.Json;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Tests.Unit.Discovery;

namespace Jadded.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class SearchAndViewTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    [PostgresFact]
    public async Task SqlAndCSharpNormaliseAlike()
    {
        foreach (var (input, expected) in SearchCorpus.Cases)
        {
            Assert.Equal(expected, await fixture.Database.ScalarAsync<string>("SELECT public.jadded_normalize($1)", input) ?? string.Empty);
            Assert.Equal(expected, ArabicSearchText.Normalize(input));
        }
    }

    [PostgresFact]
    public async Task Triggers_KeepSearchTextCurrent_AndViewsCountOnce()
    {
        using var client = fixture.Factory.CreateClient();
        var (categoryId, listingId) = await SeedAsync("trg", "+201533440001");

        async Task<string> TextAsync() =>
            await fixture.Database.ScalarAsync<string>("SELECT search_text FROM public.listings WHERE id = $1", listingId);

        Assert.Contains("ثلاجه", await TextAsync(), StringComparison.Ordinal);
        await fixture.Database.ExecuteAsync("UPDATE public.listings SET title = 'غَسّالة' WHERE id = $1", listingId);
        Assert.StartsWith("غساله", await TextAsync(), StringComparison.Ordinal);
        await fixture.Database.ExecuteAsync("UPDATE public.categories SET name_en = 'Renamed Thing' WHERE id = $1", categoryId);
        Assert.Contains("renamed thing", await TextAsync(), StringComparison.Ordinal);

        var found = await PostgresApiFactory.DataAsync(await client.GetAsync(
            new Uri($"/api/listings?search={Uri.EscapeDataString("الغساله")}", UriKind.Relative)));
        Assert.Contains(found.GetProperty("items").EnumerateArray(), i => i.GetProperty("id").GetGuid() == listingId);

        client.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0");
        for (var open = 0; open < 3; open++)
        {
            var detail = await PostgresApiFactory.DataAsync(await client.GetAsync(new Uri($"/api/listings/{listingId}", UriKind.Relative)));
            Assert.Equal(1, detail.GetProperty("viewCount").GetInt32());
        }

        // A day later the same visitor counts again, through the same upsert.
        await fixture.Database.ExecuteAsync("UPDATE public.listing_view_marks SET viewed_at = viewed_at - interval '25 hours'");
        var later = await PostgresApiFactory.DataAsync(await client.GetAsync(new Uri($"/api/listings/{listingId}", UriKind.Relative)));
        Assert.Equal(2, later.GetProperty("viewCount").GetInt32());
    }

    [PostgresFact]
    public async Task ArabicHasTrigrams_AndALargeSearchUsesTheIndex()
    {
        // An empty result means the database's ctype does not treat Arabic as letters.
        Assert.True(await fixture.Database.ScalarAsync<int>("SELECT cardinality(show_trgm('غسالة'))") > 0);

        var (_, listingId) = await SeedAsync("big", "+201533440002");
        await fixture.Database.ExecuteAsync(
            """
            INSERT INTO public.listings (id, seller_id, category_id, governorate_id, district_id, title, description, price_egp, condition, status)
            SELECT gen_random_uuid(), seller_id, category_id, governorate_id, district_id,
                   'chair ' || md5(n::text), 'wooden chair', 100, condition, status
            FROM public.listings, generate_series(1, 10000) AS n
            WHERE id = $1
            """,
            listingId);
        // Bulk inserts sit in the GIN pending list until autovacuum merges them; the planner prices a scan of
        // that list into the index path and picks a sequential scan. Merge it first, as autovacuum would.
        await fixture.Database.ExecuteAsync("SELECT gin_clean_pending_list('public.ix_listings_search_trgm'::regclass)");
        await fixture.Database.ExecuteAsync("ANALYZE public.listings");

        var plan = new StringBuilder();
        await using var command = fixture.Database.DataSource.CreateCommand(
            "EXPLAIN SELECT id FROM public.listings WHERE is_deleted = false AND search_text LIKE '%ثلاجه%'");
        await using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            plan.AppendLine(reader.GetString(0));
        }

        Assert.Contains("ix_listings_search_trgm", plan.ToString(), StringComparison.Ordinal);
        Assert.DoesNotContain("Seq Scan on listings", plan.ToString(), StringComparison.Ordinal);
    }

    private async Task<(Guid CategoryId, Guid ListingId)> SeedAsync(string name, string phone)
    {
        await using var scope = fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();
        var district = await db.Districts.Where(d => d.IsActive).Select(d => new { d.Id, d.GovernorateId }).FirstAsync();
        var categoryId = await db.Categories.Where(c => c.IsActive).Select(c => c.Id).FirstAsync();
        var seller = FeedSeller(name, phone);
        db.Users.Add(seller);

        var listing = new Listing
        {
            Id = Guid.NewGuid(), SellerId = seller.Id, CategoryId = categoryId, GovernorateId = district.GovernorateId,
            DistrictId = district.Id, Title = "تلاجة", Description = "A fridge", PriceEgp = 100,
            Condition = ListingConditions.LikeNew, Status = ListingStatuses.Approved, ExpiresAt = DateTime.UtcNow.AddDays(10),
        };
        db.Listings.Add(listing);
        await db.SaveChangesAsync();
        return (categoryId, listing.Id);
    }

    private static User FeedSeller(string name, string phone) =>
        new()
        {
            Id = Guid.NewGuid(), Email = $"{name}@jadded.test", PasswordHash = "x", FullName = name, PhoneNumber = phone,
            AccountType = UserAccountTypes.Individual, Role = UserRoles.User, IsActive = true, IsEmailVerified = true,
        };
}
