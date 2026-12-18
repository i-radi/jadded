using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.AdminGeo;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Geo;

public sealed class AdminGeoTests
{
    [Fact]
    public async Task ListAdminGovernoratesPagedHandler_ReturnsCounts_AndSortsActiveFirstByDefault()
    {
        await using var db = CreateInMemoryDb();
        var alexId = Guid.NewGuid();
        var cairoId = Guid.NewGuid();

        db.Governorates.AddRange(
            new Governorate { Id = cairoId, NameAr = "القاهرة", NameEn = "Cairo", Slug = "cairo", IsActive = false, DisplayOrder = 2 },
            new Governorate { Id = alexId, NameAr = "الإسكندرية", NameEn = "Alexandria", Slug = "alexandria", IsActive = true, DisplayOrder = 1 });
        db.Districts.AddRange(
            new District { Id = Guid.NewGuid(), GovernorateId = alexId, NameAr = "سموحة", NameEn = "Smouha", Slug = "smouha", IsActive = true, DisplayOrder = 1 },
            new District { Id = Guid.NewGuid(), GovernorateId = alexId, NameAr = "لوران", NameEn = "Laurent", Slug = "laurent", IsActive = false, DisplayOrder = 2 });
        db.GeoWaitlist.AddRange(
            new GeoWaitlistEntry { Id = Guid.NewGuid(), GovernorateId = cairoId, Email = "a@jadded.eg" },
            new GeoWaitlistEntry { Id = Guid.NewGuid(), GovernorateId = cairoId, Email = "b@jadded.eg" });
        await db.SaveChangesAsync();

        var handler = new ListAdminGovernoratesPagedHandler(db);
        var res = await handler.Handle(new ListAdminGovernoratesPagedRequest(1, 10, null, null, null, null), CancellationToken.None);

        Assert.True(res.Succeeded);
        Assert.Equal(2, res.Data!.Items.Count);
        Assert.Equal("Alexandria", res.Data.Items[0].NameEn);
        Assert.Equal(2, res.Data.Items[0].DistrictCount);
        Assert.Equal(1, res.Data.Items[0].ActiveDistrictCount);
        Assert.Equal(0, res.Data.Items[0].WaitlistCount);

        Assert.Equal("Cairo", res.Data.Items[1].NameEn);
        Assert.Equal(2, res.Data.Items[1].WaitlistCount);
    }

    [Fact]
    public async Task ToggleGovernorateHandler_CascadesToDistricts_LogsAudit_AndProtectsLastActiveGovernorate()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var alexId = Guid.NewGuid();
        var cairoId = Guid.NewGuid();
        var districtId = Guid.NewGuid();

        db.Governorates.AddRange(
            new Governorate { Id = alexId, NameAr = "الإسكندرية", NameEn = "Alexandria", Slug = "alexandria", IsActive = true, DisplayOrder = 1 },
            new Governorate { Id = cairoId, NameAr = "القاهرة", NameEn = "Cairo", Slug = "cairo", IsActive = false, DisplayOrder = 2 });
        db.Districts.Add(new District { Id = districtId, GovernorateId = cairoId, NameAr = "المعادي", NameEn = "Maadi", Slug = "maadi", IsActive = false, DisplayOrder = 1 });
        await db.SaveChangesAsync();

        var handler = new ToggleGovernorateHandler(db, new TestCurrentUser(Guid.NewGuid(), "admin@jadded.eg"), clock);

        // Cannot disable the last remaining active governorate -> 409 LAST_ACTIVE_GOVERNORATE_PROTECTED
        var lastActive = await handler.Handle(new ToggleGovernorateRequest(alexId, false), CancellationToken.None);
        Assert.False(lastActive.Succeeded);
        Assert.Equal(HttpStatusCode.Conflict, lastActive.StatusCode);
        Assert.Equal(ApiErrorCodes.LastActiveGovernorateProtected, lastActive.ErrorCode);

        // Enabling Cairo cascades IsActive = true to child districts and writes GEO_GOVERNORATE_TOGGLED
        var enableCairo = await handler.Handle(new ToggleGovernorateRequest(cairoId, true), CancellationToken.None);
        Assert.True(enableCairo.Succeeded);
        Assert.True(enableCairo.Data!.IsActive);
        Assert.True((await db.Districts.SingleAsync(x => x.Id == districtId)).IsActive);
        Assert.Contains("GEO_GOVERNORATE_TOGGLED", await db.AuditLogs.Select(x => x.Action).ToListAsync());
    }

    [Fact]
    public async Task ToggleDistrictHandler_RejectsInactiveGovernorate_AndSucceedsUnderActiveGovernorate()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var alexId = Guid.NewGuid();
        var cairoId = Guid.NewGuid();
        var alexDistrictId = Guid.NewGuid();
        var cairoDistrictId = Guid.NewGuid();

        db.Governorates.AddRange(
            new Governorate { Id = alexId, NameAr = "الإسكندرية", NameEn = "Alexandria", Slug = "alexandria", IsActive = true, DisplayOrder = 1 },
            new Governorate { Id = cairoId, NameAr = "القاهرة", NameEn = "Cairo", Slug = "cairo", IsActive = false, DisplayOrder = 2 });
        db.Districts.AddRange(
            new District { Id = alexDistrictId, GovernorateId = alexId, NameAr = "سموحة", NameEn = "Smouha", Slug = "smouha", IsActive = false, DisplayOrder = 1 },
            new District { Id = cairoDistrictId, GovernorateId = cairoId, NameAr = "المعادي", NameEn = "Maadi", Slug = "maadi", IsActive = false, DisplayOrder = 1 });
        await db.SaveChangesAsync();

        var handler = new ToggleDistrictHandler(db, new TestCurrentUser(Guid.NewGuid(), "admin@jadded.eg"), clock);

        // Enabling district under inactive governorate -> 422 GEO_AREA_INACTIVE
        var inactiveRes = await handler.Handle(new ToggleDistrictRequest(cairoDistrictId, true), CancellationToken.None);
        Assert.False(inactiveRes.Succeeded);
        Assert.Equal((HttpStatusCode)422, inactiveRes.StatusCode);
        Assert.Equal(ApiErrorCodes.GeoAreaInactive, inactiveRes.ErrorCode);

        // Enabling district under active governorate succeeds and writes GEO_DISTRICT_TOGGLED
        var activeRes = await handler.Handle(new ToggleDistrictRequest(alexDistrictId, true), CancellationToken.None);
        Assert.True(activeRes.Succeeded);
        Assert.True(activeRes.Data!.IsActive);
        Assert.Contains("GEO_DISTRICT_TOGGLED", await db.AuditLogs.Select(x => x.Action).ToListAsync());
    }

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"admin-geo-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class TestCurrentUser(Guid id, string email) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => email;
        public Guid? SessionId => null;
    }
}
