using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Features.Geo;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Geo;

public sealed class PublicGeoTests
{
    [Fact]
    public async Task GetGeoCatalogHandler_ReturnsAllGovernorates_ActiveFirst()
    {
        await using var db = CreateInMemoryDb();
        db.Governorates.AddRange(
            new Governorate { Id = Guid.NewGuid(), NameAr = "القاهرة", NameEn = "Cairo", Slug = "cairo", IsActive = false, DisplayOrder = 2 },
            new Governorate { Id = Guid.NewGuid(), NameAr = "الإسكندرية", NameEn = "Alexandria", Slug = "alexandria", IsActive = true, DisplayOrder = 1 });
        await db.SaveChangesAsync();

        var handler = new GetGeoCatalogHandler(db);
        var res = await handler.Handle(new GetGeoCatalogRequest(), CancellationToken.None);

        Assert.True(res.Succeeded);
        Assert.Equal(2, res.Data!.Count);
        Assert.Equal("Alexandria", res.Data[0].NameEn);
        Assert.True(res.Data[0].IsActive);
        Assert.Equal("Cairo", res.Data[1].NameEn);
        Assert.False(res.Data[1].IsActive);
    }

    [Fact]
    public async Task GetActiveGeoHandler_ReturnsOnlyActiveGovernoratesAndActiveDistricts()
    {
        await using var db = CreateInMemoryDb();
        var alexId = Guid.NewGuid();
        var cairoId = Guid.NewGuid();

        db.Governorates.AddRange(
            new Governorate { Id = alexId, NameAr = "الإسكندرية", NameEn = "Alexandria", Slug = "alexandria", IsActive = true, DisplayOrder = 1 },
            new Governorate { Id = cairoId, NameAr = "القاهرة", NameEn = "Cairo", Slug = "cairo", IsActive = false, DisplayOrder = 2 });
        db.Districts.AddRange(
            new District { Id = Guid.NewGuid(), GovernorateId = alexId, NameAr = "سموحة", NameEn = "Smouha", Slug = "smouha", IsActive = true, DisplayOrder = 1 },
            new District { Id = Guid.NewGuid(), GovernorateId = alexId, NameAr = "لوران", NameEn = "Laurent", Slug = "laurent", IsActive = false, DisplayOrder = 2 },
            new District { Id = Guid.NewGuid(), GovernorateId = cairoId, NameAr = "المعادي", NameEn = "Maadi", Slug = "maadi", IsActive = true, DisplayOrder = 1 });
        await db.SaveChangesAsync();

        var handler = new GetActiveGeoHandler(db);
        var res = await handler.Handle(new GetActiveGeoRequest(), CancellationToken.None);

        Assert.True(res.Succeeded);
        Assert.Single(res.Data!);
        Assert.Equal("Alexandria", res.Data![0].NameEn);
        Assert.Single(res.Data[0].Districts);
        Assert.Equal("Smouha", res.Data[0].Districts[0].NameEn);
    }

    [Fact]
    public async Task JoinGeoWaitlistHandler_HandlesNewDuplicateActiveAndInactiveDistrict()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var alexId = Guid.NewGuid();
        var cairoId = Guid.NewGuid();
        var inactiveAlexDistrictId = Guid.NewGuid();

        db.Governorates.AddRange(
            new Governorate { Id = alexId, NameAr = "الإسكندرية", NameEn = "Alexandria", Slug = "alexandria", IsActive = true, DisplayOrder = 1 },
            new Governorate { Id = cairoId, NameAr = "القاهرة", NameEn = "Cairo", Slug = "cairo", IsActive = false, DisplayOrder = 2 });
        db.Districts.Add(new District
        {
            Id = inactiveAlexDistrictId,
            GovernorateId = alexId,
            NameAr = "برج العرب",
            NameEn = "Borg El Arab",
            Slug = "borg-el-arab",
            IsActive = false,
            DisplayOrder = 33,
        });
        await db.SaveChangesAsync();

        var handler = new JoinGeoWaitlistHandler(db, new AnonymousCurrentUser(), clock);

        // New waitlist entry -> 201 Created, alreadyJoined: false, normalized +20 phone
        var created = await handler.Handle(new JoinGeoWaitlistRequest(cairoId, null, "01012345678", null), CancellationToken.None);
        Assert.True(created.Succeeded);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        Assert.False(created.Data!.AlreadyJoined);
        Assert.Equal("+201012345678", (await db.GeoWaitlist.SingleAsync()).PhoneNumber);

        // Duplicate signup -> 200 OK, alreadyJoined: true, no 2nd row
        var duplicate = await handler.Handle(new JoinGeoWaitlistRequest(cairoId, null, "01012345678", null), CancellationToken.None);
        Assert.True(duplicate.Succeeded);
        Assert.Equal(HttpStatusCode.OK, duplicate.StatusCode);
        Assert.True(duplicate.Data!.AlreadyJoined);
        Assert.Single(await db.GeoWaitlist.ToListAsync());

        // Active governorate -> 422 GEO_AREA_ALREADY_ACTIVE
        var activeGov = await handler.Handle(new JoinGeoWaitlistRequest(alexId, null, "01112345678", null), CancellationToken.None);
        Assert.False(activeGov.Succeeded);
        Assert.Equal((HttpStatusCode)422, activeGov.StatusCode);
        Assert.Equal(ApiErrorCodes.GeoAreaAlreadyActive, activeGov.ErrorCode);

        // Inactive district inside active governorate -> 201 Created
        var inactiveDistrict = await handler.Handle(new JoinGeoWaitlistRequest(alexId, inactiveAlexDistrictId, null, "borg@jadded.eg"), CancellationToken.None);
        Assert.True(inactiveDistrict.Succeeded);
        Assert.Equal(HttpStatusCode.Created, inactiveDistrict.StatusCode);
        Assert.False(inactiveDistrict.Data!.AlreadyJoined);
    }

    [Fact]
    public async Task GeoGuards_RequireActiveDistrictAsync_EnforcesActiveGovernorateAndDistrict()
    {
        await using var db = CreateInMemoryDb();
        var activeGovId = Guid.NewGuid();
        var inactiveGovId = Guid.NewGuid();
        var activeDistrictId = Guid.NewGuid();
        var inactiveDistrictId = Guid.NewGuid();
        var districtInInactiveGovId = Guid.NewGuid();

        db.Governorates.AddRange(
            new Governorate { Id = activeGovId, NameAr = "الإسكندرية", NameEn = "Alexandria", Slug = "alexandria", IsActive = true },
            new Governorate { Id = inactiveGovId, NameAr = "القاهرة", NameEn = "Cairo", Slug = "cairo", IsActive = false });
        db.Districts.AddRange(
            new District { Id = activeDistrictId, GovernorateId = activeGovId, NameAr = "سموحة", NameEn = "Smouha", Slug = "smouha", IsActive = true },
            new District { Id = inactiveDistrictId, GovernorateId = activeGovId, NameAr = "لوران", NameEn = "Laurent", Slug = "laurent", IsActive = false },
            new District { Id = districtInInactiveGovId, GovernorateId = inactiveGovId, NameAr = "المعادي", NameEn = "Maadi", Slug = "maadi", IsActive = true });
        await db.SaveChangesAsync();

        var responses = new TestResponseHandler();

        var missing = await GeoGuards.RequireActiveDistrictAsync<string>(db, responses, Guid.NewGuid(), CancellationToken.None);
        Assert.NotNull(missing);
        Assert.Equal(HttpStatusCode.NotFound, missing!.StatusCode);
        Assert.Equal(ApiErrorCodes.DistrictNotFound, missing.ErrorCode);

        var inactiveDist = await GeoGuards.RequireActiveDistrictAsync<string>(db, responses, inactiveDistrictId, CancellationToken.None);
        Assert.NotNull(inactiveDist);
        Assert.Equal((HttpStatusCode)422, inactiveDist!.StatusCode);
        Assert.Equal(ApiErrorCodes.GeoAreaInactive, inactiveDist.ErrorCode);

        var inactiveGov = await GeoGuards.RequireActiveDistrictAsync<string>(db, responses, districtInInactiveGovId, CancellationToken.None);
        Assert.NotNull(inactiveGov);
        Assert.Equal((HttpStatusCode)422, inactiveGov!.StatusCode);
        Assert.Equal(ApiErrorCodes.GeoAreaInactive, inactiveGov.ErrorCode);

        var ok = await GeoGuards.RequireActiveDistrictAsync<string>(db, responses, activeDistrictId, CancellationToken.None);
        Assert.Null(ok);
    }

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"public-geo-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class TestResponseHandler : ResponseHandler;

    private sealed class AnonymousCurrentUser : ICurrentUser
    {
        public Guid Id => Guid.Empty;
        public string Email => string.Empty;
        public Guid? SessionId => null;
    }
}
