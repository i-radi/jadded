using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminGeo;
using Jadded.Application.Features.Geo;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Geo;

public sealed class AdminDistrictTests
{
    private static readonly Guid _openId = Guid.NewGuid();
    private static readonly Guid _closedId = Guid.NewGuid();
    private static readonly FakeTimeProvider _clock = new(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));

    private static CreateDistrictRequest NewDistrict(Guid governorateId) =>
        new(governorateId, "  الحي الأول ", " First District ", " borg-first-district ", 30.895m, 29.58m, 1, true);

    private static UpdateDistrictRequest Edit(Guid districtId, string slug, bool isActive = true) =>
        new(districtId, "الحي الثاني", "Second District", slug, 30.885m, 29.565m, 2, isActive);

    [Fact]
    public async Task Create_SavesTrimmedDistrict_Audits_AndShowsInPublicCatalog()
    {
        await using var db = await CreateDbAsync();

        var res = await CreateHandler(db).Handle(NewDistrict(_openId), CancellationToken.None);

        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        Assert.Equal("First District", res.Data!.NameEn);
        Assert.Equal("borg-first-district", res.Data.Slug);
        var audit = await db.AuditLogs.SingleAsync();
        Assert.Equal("DISTRICT_CREATED", audit.Action);
        Assert.Contains("lat=30.895000", audit.NewValue, StringComparison.Ordinal);

        var catalog = await new GetActiveGeoHandler(db).Handle(new GetActiveGeoRequest(), CancellationToken.None);
        Assert.Contains(catalog.Data!.Single().Districts, d => d.Slug == "borg-first-district");
    }

    [Fact]
    public async Task Create_AllowsActiveDistrictInInactiveGovernorate_AndRejectsUnknownGovernorate()
    {
        await using var db = await CreateDbAsync();

        var closed = await CreateHandler(db).Handle(NewDistrict(_closedId), CancellationToken.None);
        var unknown = await CreateHandler(db).Handle(NewDistrict(Guid.NewGuid()), CancellationToken.None);

        Assert.True(closed.Succeeded);
        Assert.True(closed.Data!.IsActive);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
        Assert.Equal(ApiErrorCodes.GovernorateNotFound, unknown.ErrorCode);
    }

    [Fact]
    public async Task Update_ChangesValues_AndAuditsOldAndNew()
    {
        await using var db = await CreateDbAsync();
        var id = (await CreateHandler(db).Handle(NewDistrict(_openId), CancellationToken.None)).Data!.Id;

        var res = await UpdateHandler(db).Handle(Edit(id, "borg-second-district", isActive: false), CancellationToken.None);

        Assert.True(res.Succeeded);
        Assert.Equal(30.885m, res.Data!.Latitude);
        Assert.False(res.Data.IsActive);
        var audit = await db.AuditLogs.SingleAsync(a => a.Action == "DISTRICT_UPDATED");
        Assert.Contains("slug=borg-first-district", audit.OldValue, StringComparison.Ordinal);
        Assert.Contains("slug=borg-second-district", audit.NewValue, StringComparison.Ordinal);
    }

    [Fact]
    public async Task DuplicateSlug_IsRejected_AcrossGovernorates_OnCreateAndUpdate()
    {
        await using var db = await CreateDbAsync();
        await CreateHandler(db).Handle(NewDistrict(_openId), CancellationToken.None);
        var other = await CreateHandler(db).Handle(NewDistrict(_openId) with { Slug = "other" }, CancellationToken.None);

        var created = await CreateHandler(db).Handle(NewDistrict(_closedId), CancellationToken.None);
        var updated = await UpdateHandler(db).Handle(Edit(other.Data!.Id, "borg-first-district"), CancellationToken.None);
        var keptOwnSlug = await UpdateHandler(db).Handle(Edit(other.Data.Id, "other"), CancellationToken.None);

        Assert.Equal(HttpStatusCode.Conflict, created.StatusCode);
        Assert.Equal(ApiErrorCodes.DistrictSlugDuplicate, created.ErrorCode);
        Assert.Equal(ApiErrorCodes.DistrictSlugDuplicate, updated.ErrorCode);
        Assert.True(keptOwnSlug.Succeeded);
    }

    [Theory]
    [InlineData(21.9, 30.0)]
    [InlineData(31.8, 30.0)]
    [InlineData(30.0, 24.6)]
    [InlineData(30.0, 37.0)]
    public async Task CoordinatesOutsideEgypt_AreRejected_OnCreateAndUpdate(double latitude, double longitude)
    {
        await using var db = await CreateDbAsync();
        var id = (await CreateHandler(db).Handle(NewDistrict(_openId), CancellationToken.None)).Data!.Id;
        var lat = (decimal)latitude;
        var lon = (decimal)longitude;

        var created = await CreateHandler(db).Handle(
            NewDistrict(_openId) with { Slug = "outside", Latitude = lat, Longitude = lon }, CancellationToken.None);
        var updated = await UpdateHandler(db).Handle(
            Edit(id, "outside") with { Latitude = lat, Longitude = lon }, CancellationToken.None);

        Assert.Equal((HttpStatusCode)422, created.StatusCode);
        Assert.Equal(ApiErrorCodes.DistrictCoordinatesInvalid, created.ErrorCode);
        Assert.Equal(ApiErrorCodes.DistrictCoordinatesInvalid, updated.ErrorCode);
    }

    [Fact]
    public async Task Update_AppliesActivationGuard_ButKeepsActiveDistrictOfClosedGovernorateEditable()
    {
        await using var db = await CreateDbAsync();
        var active = (await CreateHandler(db).Handle(NewDistrict(_closedId), CancellationToken.None)).Data!.Id;
        var inactive = (await CreateHandler(db).Handle(
            NewDistrict(_closedId) with { Slug = "off", IsActive = false }, CancellationToken.None)).Data!.Id;

        var edit = await UpdateHandler(db).Handle(Edit(active, "borg-first-district"), CancellationToken.None);
        var enable = await UpdateHandler(db).Handle(Edit(inactive, "off"), CancellationToken.None);
        var unknown = await UpdateHandler(db).Handle(Edit(Guid.NewGuid(), "x"), CancellationToken.None);

        Assert.True(edit.Succeeded);
        Assert.Equal(ApiErrorCodes.GeoAreaInactive, enable.ErrorCode);
        Assert.Equal(ApiErrorCodes.DistrictNotFound, unknown.ErrorCode);
    }

    [Theory]
    [InlineData("", "Name", "slug", 1, false)]
    [InlineData("اسم", "   ", "slug", 1, false)]
    [InlineData("اسم", "Name", "Bad Slug", 1, false)]
    [InlineData("اسم", "Name", "double--hyphen", 1, false)]
    [InlineData("اسم", "Name", "slug", -1, false)]
    [InlineData("اسم", "Name", "slug", 10000, false)]
    [InlineData("اسم", "Name", " borg-el-1800 ", 9999, true)]
    public void Validators_EnforceNamesSlugAndOrder(string nameAr, string nameEn, string slug, int order, bool valid)
    {
        var create = new CreateDistrictRequest(Guid.NewGuid(), nameAr, nameEn, slug, 30m, 30m, order, true);
        var update = new UpdateDistrictRequest(Guid.NewGuid(), nameAr, nameEn, slug, 30m, 30m, order, true);

        Assert.Equal(valid, new CreateDistrictRequestValidator().Validate(create).IsValid);
        Assert.Equal(valid, new UpdateDistrictRequestValidator().Validate(update).IsValid);
    }

    private static CreateDistrictHandler CreateHandler(ApplicationDBContext db) =>
        new(db, new Admin(), _clock);

    private static UpdateDistrictHandler UpdateHandler(ApplicationDBContext db) =>
        new(db, new Admin(), _clock);

    private static async Task<ApplicationDBContext> CreateDbAsync()
    {
        var db = new ApplicationDBContext(new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"admin-district-{Guid.NewGuid():N}")
            .Options);
        db.Governorates.AddRange(
            new Governorate { Id = _openId, NameAr = "الإسكندرية", NameEn = "Alexandria", Slug = "alexandria", IsActive = true },
            new Governorate { Id = _closedId, NameAr = "القاهرة", NameEn = "Cairo", Slug = "cairo", IsActive = false });
        await db.SaveChangesAsync();
        return db;
    }

    private sealed class Admin : ICurrentUser
    {
        public Guid Id { get; } = Guid.NewGuid();
        public string Email => "admin@jadded.eg";
        public Guid? SessionId => null;
    }
}
