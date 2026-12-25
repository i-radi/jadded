using System.Globalization;
using System.Text.RegularExpressions;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Geo;
using Jadded.Tests.Unit.Subscriptions;

namespace Jadded.Tests.Unit.Discovery;

/// <summary>STORY-046: migration 0017 and proximity over the rows it seeds.</summary>
public sealed class BorgElArabNeighbourhoodTests
{
    private const string _generalId = "21000000-0000-0000-0001-000000000033";

    [Fact]
    public void Migration0017_SeedsNineOrderedNeighbourhoods_AndGuardsTheReorder()
    {
        var sql = ReadMigration();
        var rows = ParseRows(sql);

        Assert.Equal(9, rows.Count);
        Assert.Equal(Enumerable.Range(1, 9), rows.Select(r => r.DisplayOrder));
        Assert.Equal(
            Enumerable.Range(101, 9).Select(n => $"21000000-0000-0000-0001-000000000{n}"),
            rows.Select(r => r.Id.ToString()));
        Assert.Contains("IF NOT EXISTS (SELECT 1 FROM public.districts WHERE id = '21000000-0000-0000-0001-000000000101')", sql, StringComparison.Ordinal);
        Assert.Contains("SET display_order = display_order + 10", sql, StringComparison.Ordinal);
        Assert.Contains("name_ar = 'برج العرب الجديدة (عام)'", sql, StringComparison.Ordinal);
        Assert.Contains("display_order = 10,", sql, StringComparison.Ordinal);
        Assert.Contains(_generalId, sql, StringComparison.Ordinal);
        Assert.Contains("ON CONFLICT DO NOTHING", sql, StringComparison.Ordinal);
    }

    [Fact]
    public async Task SameDistrictRadius_ReturnsOnlyThatNeighbourhood()
    {
        var (world, districts) = await SeedAsync();
        await using var db = world.Db;

        var titles = await FeedAsync(world, districts["borg-el-1800"], 0, new FakeAppSettingsStore());

        Assert.Equal(["borg-el-1800"], titles);
    }

    [Fact]
    public async Task TenKilometres_ReturnsNeighbouringAreasInAscendingDistance()
    {
        var (world, districts) = await SeedAsync();
        await using var db = world.Db;

        var titles = await FeedAsync(world, districts["borg-el-1800"], 10, SubscriptionTestKit.PaidSettings());

        Assert.Equal(
            [
                "borg-el-1800", "borg-second-district", "borg-el-1200", "borg-first-district", "borg-ebny-beitak",
                "borg-14-buildings", "borg-army-housing", "old-borg-el-arab", "bahig",
            ],
            titles);
    }

    [Fact]
    public async Task TenKilometres_WhilePaidPlansAreOff_ReturnsTheSameAreas_OwnDistrictFirst()
    {
        var (world, districts) = await SeedAsync();
        await using var db = world.Db;

        var titles = await FeedAsync(world, districts["borg-el-1800"], 10, new FakeAppSettingsStore());

        Assert.Equal("borg-el-1800", titles[0]);
        Assert.Equal(districts.Keys.Order(), titles.Order());
    }

    private static async Task<(DiscoveryWorld World, Dictionary<string, District> Districts)> SeedAsync()
    {
        var world = await DiscoveryWorld.CreateAsync();
        var districts = ParseRows(ReadMigration()).ToDictionary(r => r.Slug, r => new District
        {
            Id = r.Id,
            GovernorateId = world.Alexandria.Id,
            NameAr = r.Slug,
            NameEn = r.Slug,
            Slug = r.Slug,
            Latitude = r.Latitude,
            Longitude = r.Longitude,
            IsActive = true,
            DisplayOrder = r.DisplayOrder,
        });
        world.Db.Districts.AddRange(districts.Values);
        foreach (var (slug, district) in districts)
        {
            world.AddListing(world.Individual, district, slug);
        }

        world.AddListing(world.Individual, world.Smouha, "Alexandria city");
        await world.Db.SaveChangesAsync();
        return (world, districts);
    }

    private static async Task<List<string>> FeedAsync(DiscoveryWorld world, District district, int radiusKm, IAppSettingsStore settings)
    {
        var response = await new ListPublicListingsHandler(world.Db, DiscoveryTestUser.Guest, settings, world.Clock)
            .Handle(new ListPublicListingsRequest(DistrictId: district.Id, RadiusKm: radiusKm), CancellationToken.None);
        return response.Data!.Items.Select(i => i.Title).ToList();
    }

    private static List<(Guid Id, string Slug, decimal Latitude, decimal Longitude, int DisplayOrder)> ParseRows(string sql) =>
        Regex.Matches(sql, @"\('(21[0-9a-f-]+)', '[0-9a-f-]+', '[^']*', '[^']*', '([a-z0-9-]+)', ([0-9.]+), ([0-9.]+), true, (\d+)\)")
            .Select(m => (
                Guid.Parse(m.Groups[1].Value),
                m.Groups[2].Value,
                decimal.Parse(m.Groups[3].Value, CultureInfo.InvariantCulture),
                decimal.Parse(m.Groups[4].Value, CultureInfo.InvariantCulture),
                int.Parse(m.Groups[5].Value, CultureInfo.InvariantCulture)))
            .ToList();

    private static string ReadMigration()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var path = Path.Combine(dir.FullName, "db", "migrations", "0017_borg_el_arab_neighbourhoods.sql");
            if (File.Exists(path))
            {
                return File.ReadAllText(path);
            }

            dir = dir.Parent;
        }

        throw new FileNotFoundException("Migration 0017 was not found.");
    }
}
