using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Jadded.Domain.Geo;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Geo;

public sealed class GeoDistanceAndSeedTests
{
    [Fact]
    public void HaversineKm_AndBoundingBox_ComputeAccurateAlexandriaDistances()
    {
        // Same point returns 0.0
        Assert.Equal(0.0, GeoDistance.HaversineKm(31.2156, 29.9420, 31.2156, 29.9420));

        // Smouha -> Sidi Gaber (< 1 km)
        var smouhaToSidiGaber = GeoDistance.HaversineKm(31.2156, 29.9420, 31.2188, 29.9422);
        Assert.InRange(smouhaToSidiGaber, 0.1, 1.0);

        // Smouha -> Borg El Arab (~45-60 km)
        var smouhaToBorgElArab = GeoDistance.HaversineKm(31.2156, 29.9420, 30.8442, 29.5469);
        Assert.InRange(smouhaToBorgElArab, 45.0, 60.0);

        // BoundingBox (5 km around Sidi Gaber) includes Smouha and excludes Borg El Arab / Cairo
        var box = GeoDistance.BoundingBox(31.2188, 29.9422, 5.0);
        Assert.InRange(31.2156, box.MinLat, box.MaxLat);
        Assert.InRange(29.9420, box.MinLon, box.MaxLon);
        Assert.False(30.8442 >= box.MinLat && 30.8442 <= box.MaxLat);
        Assert.False(30.0444 >= box.MinLat && 30.0444 <= box.MaxLat);
    }

    [Fact]
    public void Migration0005_Exists_SeedsAll27GovernoratesAnd33AlexandriaDistrictsIdempotently()
    {
        var migrationPath = FindRepoFile("db", "migrations", "0005_egypt_geo_catalog_and_waitlist.sql");
        Assert.True(File.Exists(migrationPath), $"Expected migration at {migrationPath}");

        var sql = File.ReadAllText(migrationPath);

        for (var i = 1; i <= 27; i++)
        {
            var govId = $"20000000-0000-0000-0000-{i:D12}";
            Assert.Contains(govId, sql, StringComparison.OrdinalIgnoreCase);
        }

        // Alexandria is active
        Assert.Contains("('20000000-0000-0000-0000-000000000001', 'الإسكندرية', 'Alexandria', 'alexandria', 31.200092, 29.918739, true, 1)", sql);

        // 33 Alexandria neighborhoods
        var districtMatches = Regex.Matches(sql, @"21000000-0000-0000-0001-0000000000\d{2}");
        Assert.Equal(33, districtMatches.Count);

        // Idempotent ON CONFLICT (id) DO NOTHING
        Assert.Contains("ON CONFLICT (id) DO NOTHING", sql, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Migration0009_Exists_PrioritizesNewBorgElArabFirst()
    {
        var migrationPath = FindRepoFile("db", "migrations", "0009_prioritize_borg_el_arab.sql");
        Assert.True(File.Exists(migrationPath), $"Expected migration at {migrationPath}");

        var sql = File.ReadAllText(migrationPath);
        Assert.Contains("SET display_order = 0", sql, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("new-borg-el-arab", sql, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ApplicationDbContext_CanAddAndQueryGovernorateDistrictAndWaitlistEntry()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"geo-{Guid.NewGuid():N}")
            .Options;
        await using var db = new ApplicationDBContext(options);

        var govId = Guid.Parse("20000000-0000-0000-0000-000000000001");
        var districtId = Guid.Parse("21000000-0000-0000-0001-000000000001");

        db.Governorates.Add(new Governorate
        {
            Id = govId,
            NameAr = "الإسكندرية",
            NameEn = "Alexandria",
            Slug = "alexandria",
            Latitude = 31.200092m,
            Longitude = 29.918739m,
            IsActive = true,
            DisplayOrder = 1,
        });
        db.Districts.Add(new District
        {
            Id = districtId,
            GovernorateId = govId,
            NameAr = "المنتزه",
            NameEn = "Montazah",
            Slug = "montazah",
            Latitude = 31.2886m,
            Longitude = 30.0169m,
            IsActive = true,
            DisplayOrder = 1,
        });
        db.GeoWaitlist.Add(new GeoWaitlistEntry
        {
            Id = Guid.NewGuid(),
            GovernorateId = Guid.Parse("20000000-0000-0000-0000-000000000002"),
            Email = "cairo-waitlist@jadded.eg",
            PhoneNumber = "+201012345678",
        });
        await db.SaveChangesAsync();

        var loadedGov = await db.Governorates.Include(g => g.Districts).SingleAsync(g => g.Id == govId);
        Assert.Equal("Alexandria", loadedGov.NameEn);
        Assert.Single(loadedGov.Districts);
        Assert.Equal("Montazah", loadedGov.Districts.Single().NameEn);
        Assert.Single(await db.GeoWaitlist.ToListAsync());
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
}
