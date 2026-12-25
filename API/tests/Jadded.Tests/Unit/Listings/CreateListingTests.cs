using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.AdminUsers;
using Jadded.Application.Features.Auth;
using Jadded.Application.Features.Listings;
using Jadded.Application.Notifications;
using Jadded.Domain.Categories;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Subscriptions;
using Jadded.Tests.Unit.Security;

namespace Jadded.Tests.Unit.Listings;

public sealed class CreateListingTests
{
    [Fact]
    public async Task CreateListingHandler_HappyPath_CreatesPendingReviewListingWithAuditLog()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var (seller, _, leafCat, _, activeDist, _) = await SeedBaseAsync(db);

        var handler = new CreateListingHandler(db, new TestCurrentUser(seller.Id, seller.Email), SubscriptionTestKit.QuotaProvider(db), new FakeAppSettingsStore(), new NoOpListingNotificationDispatcher(), new EmptyHeaderAccessor(), clock, NullLogger<CreateListingHandler>.Instance, new Jadded.Tests.Unit.Subscriptions.FakeFileStorage());
        var res = await handler.Handle(BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id), CancellationToken.None);

        Assert.True(res.Succeeded);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        Assert.Equal(ListingStatuses.PendingReview, res.Data!.Status);
        Assert.Null(res.Data.ApprovedAt);
        Assert.Null(res.Data.ExpiresAt);
        Assert.Equal(activeDist.GovernorateId, res.Data.GovernorateId);
        Assert.Equal(3, res.Data.Photos.Count);
        Assert.Contains("LISTING_CREATED", await db.AuditLogs.Select(x => x.Action).ToListAsync());
    }

    [Fact]
    public async Task CreateListingHandler_PhoneAndQuotaGates_ReturnExpected403Codes()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var (seller, _, leafCat, _, activeDist, _) = await SeedBaseAsync(db);

        // Phone gate: null PhoneNumber -> 403 PROFILE_PHONE_REQUIRED
        seller.PhoneNumber = null;
        await db.SaveChangesAsync();

        var handler = new CreateListingHandler(db, new TestCurrentUser(seller.Id, seller.Email), SubscriptionTestKit.QuotaProvider(db), new FakeAppSettingsStore(), new NoOpListingNotificationDispatcher(), new EmptyHeaderAccessor(), clock, NullLogger<CreateListingHandler>.Instance, new Jadded.Tests.Unit.Subscriptions.FakeFileStorage());
        var noPhone = await handler.Handle(BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id), CancellationToken.None);
        Assert.False(noPhone.Succeeded);
        Assert.Equal(HttpStatusCode.Forbidden, noPhone.StatusCode);
        Assert.Equal(ApiErrorCodes.ProfilePhoneRequired, noPhone.ErrorCode);

        // Restore phone, create 1st listing, then 2nd hits quota -> 403 LISTING_QUOTA_EXCEEDED
        seller.PhoneNumber = "+201012345678";
        await db.SaveChangesAsync();
        Assert.True((await handler.Handle(BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id), CancellationToken.None)).Succeeded);

        var overQuota = await handler.Handle(BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id), CancellationToken.None);
        Assert.False(overQuota.Succeeded);
        Assert.Equal(HttpStatusCode.Forbidden, overQuota.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingQuotaExceeded, overQuota.ErrorCode);
    }

    [Fact]
    public async Task CreateListingHandler_PhotoOwnershipCountAndDefectRules_Return422()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var (seller, _, leafCat, _, activeDist, _) = await SeedBaseAsync(db);
        var handler = new CreateListingHandler(db, new TestCurrentUser(seller.Id, seller.Email), SubscriptionTestKit.QuotaProvider(db), new FakeAppSettingsStore(), new NoOpListingNotificationDispatcher(), new EmptyHeaderAccessor(), clock, NullLogger<CreateListingHandler>.Instance, new Jadded.Tests.Unit.Subscriptions.FakeFileStorage());

        // < 3 photos -> 422 LISTING_MIN_PHOTOS_REQUIRED
        var tooFew = BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id) with
        {
            Photos = MakePhotos(seller.Id, 2),
        };
        var tooFewRes = await handler.Handle(tooFew, CancellationToken.None);
        Assert.False(tooFewRes.Succeeded);
        Assert.Equal((HttpStatusCode)422, tooFewRes.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingMinPhotosRequired, tooFewRes.ErrorCode);

        // > 8 photos -> 422 LISTING_MIN_PHOTOS_REQUIRED
        var tooMany = BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id) with
        {
            Photos = MakePhotos(seller.Id, 9),
        };
        var tooManyRes = await handler.Handle(tooMany, CancellationToken.None);
        Assert.False(tooManyRes.Succeeded);
        Assert.Equal((HttpStatusCode)422, tooManyRes.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingMinPhotosRequired, tooManyRes.ErrorCode);

        // Foreign storageKey -> 422 INVALID_FILE_TYPE
        var foreignPhotos = MakePhotos(Guid.NewGuid(), 3);
        var foreignRes = await handler.Handle(BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id) with { Photos = foreignPhotos }, CancellationToken.None);
        Assert.False(foreignRes.Succeeded);
        Assert.Equal((HttpStatusCode)422, foreignRes.StatusCode);
        Assert.Equal(ApiErrorCodes.InvalidFileType, foreignRes.ErrorCode);

        // Duplicate storageKey -> 422 INVALID_FILE_TYPE
        var dupPhoto = MakePhotos(seller.Id, 1)[0];
        var dupRes = await handler.Handle(BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id) with { Photos = [dupPhoto, dupPhoto, dupPhoto] }, CancellationToken.None);
        Assert.False(dupRes.Succeeded);
        Assert.Equal((HttpStatusCode)422, dupRes.StatusCode);
        Assert.Equal(ApiErrorCodes.InvalidFileType, dupRes.ErrorCode);

        // NeedsMaintenance with short/blank defectDescription -> 422 DEFECT_DESCRIPTION_REQUIRED
        var badDefect = BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id) with
        {
            Condition = ListingConditions.NeedsMaintenance,
            DefectDescription = "short",
        };
        var badDefectRes = await handler.Handle(badDefect, CancellationToken.None);
        Assert.False(badDefectRes.Succeeded);
        Assert.Equal((HttpStatusCode)422, badDefectRes.StatusCode);
        Assert.Equal(ApiErrorCodes.DefectDescriptionRequired, badDefectRes.ErrorCode);
    }

    [Fact]
    public async Task CreateListingHandler_CategoryPriceFloorGeoAndAttributes_EnforcesRules()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var (seller, parentCat, leafCat, inactiveCat, activeDist, inactiveDist) = await SeedBaseAsync(db);
        var handler = new CreateListingHandler(db, new TestCurrentUser(seller.Id, seller.Email), SubscriptionTestKit.QuotaProvider(db), new FakeAppSettingsStore(), new NoOpListingNotificationDispatcher(), new EmptyHeaderAccessor(), clock, NullLogger<CreateListingHandler>.Instance, new Jadded.Tests.Unit.Subscriptions.FakeFileStorage());

        // Parent category -> 422 CATEGORY_LEAF_REQUIRED
        var parentRes = await handler.Handle(BuildValidRequest(seller.Id, parentCat.Id, activeDist.Id), CancellationToken.None);
        Assert.Equal(ApiErrorCodes.CategoryLeafRequired, parentRes.ErrorCode);

        // Inactive category -> 422 CATEGORY_INACTIVE
        var inactiveCatRes = await handler.Handle(BuildValidRequest(seller.Id, inactiveCat.Id, activeDist.Id), CancellationToken.None);
        Assert.Equal(ApiErrorCodes.CategoryInactive, inactiveCatRes.ErrorCode);

        // Inactive district -> 422 GEO_AREA_INACTIVE
        var inactiveGeoRes = await handler.Handle(BuildValidRequest(seller.Id, leafCat.Id, inactiveDist.Id), CancellationToken.None);
        Assert.Equal(ApiErrorCodes.GeoAreaInactive, inactiveGeoRes.ErrorCode);

        // Missing required attribute -> 422 LISTING_ATTRIBUTES_INVALID
        var badAttrs = BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id) with { AttributesJson = "{}" };
        var badAttrsRes = await handler.Handle(badAttrs, CancellationToken.None);
        Assert.Equal(ApiErrorCodes.ListingAttributesInvalid, badAttrsRes.ErrorCode);

        // UsedGood below MinAllowedPriceEgp (1500) -> 422 CATEGORY_PRICE_BELOW_MINIMUM
        var lowPrice = BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id) with { PriceEgp = 1200m };
        var lowPriceRes = await handler.Handle(lowPrice, CancellationToken.None);
        Assert.Equal(ApiErrorCodes.CategoryPriceBelowMinimum, lowPriceRes.ErrorCode);

        // NeedsMaintenance at 30% of 1500 (= 450 >= 250) passes!
        var maintenanceOk = BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id) with
        {
            Condition = ListingConditions.NeedsMaintenance,
            DefectDescription = "Compressor needs gas refill and door seal replacement",
            PriceEgp = 450m,
        };
        var okRes = await handler.Handle(maintenanceOk, CancellationToken.None);
        Assert.True(okRes.Succeeded);
        Assert.Equal(HttpStatusCode.Created, okRes.StatusCode);
    }

    [Fact]
    public async Task BanDeleteAndQuota_HooksWorkCorrectly()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var (seller, _, leafCat, _, activeDist, _) = await SeedBaseAsync(db);
        var adminId = Guid.NewGuid();
        db.Users.Add(new User { Id = adminId, FullName = "Admin", Email = "admin@jadded.eg", Role = UserRoles.Admin, IsActive = true, IsEmailVerified = true });
        await db.SaveChangesAsync();

        var quotaHandler = new GetSellerQuotaHandler(db, new TestCurrentUser(seller.Id, seller.Email), SubscriptionTestKit.QuotaProvider(db), TimeProvider.System);
        var beforeQuota = await quotaHandler.Handle(new GetSellerQuotaRequest(), CancellationToken.None);
        Assert.Equal("starter", beforeQuota.Data!.PlanCode);
        Assert.Equal(1, beforeQuota.Data.MaxActiveListings);
        Assert.Equal(0, beforeQuota.Data.ActiveListingsCount);
        Assert.Equal(1, beforeQuota.Data.RemainingSlots);
        Assert.Equal(30, beforeQuota.Data.ListingDurationDays);

        var createHandler = new CreateListingHandler(db, new TestCurrentUser(seller.Id, seller.Email), SubscriptionTestKit.QuotaProvider(db), new FakeAppSettingsStore(), new NoOpListingNotificationDispatcher(), new EmptyHeaderAccessor(), clock, NullLogger<CreateListingHandler>.Instance, new Jadded.Tests.Unit.Subscriptions.FakeFileStorage());
        var created = await createHandler.Handle(BuildValidRequest(seller.Id, leafCat.Id, activeDist.Id), CancellationToken.None);
        Assert.True(created.Succeeded);

        var afterQuota = await quotaHandler.Handle(new GetSellerQuotaRequest(), CancellationToken.None);
        Assert.Equal(1, afterQuota.Data!.ActiveListingsCount);
        Assert.Equal(0, afterQuota.Data.RemainingSlots);

        // BanUserHandler rejects active QuotaConsuming listings with "Account banned"
        var banHandler = new BanUserHandler(
            db,
            new TestCurrentUser(adminId, "admin@jadded.eg"),
            new NoOpAccessTokenStateCheck(),
            new NoOpEmailSender(),
            Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.Resolver(db),
            clock,
            NullLogger<BanUserHandler>.Instance);
        var banRes = await banHandler.Handle(new BanUserRequest(seller.Id, "Fraudulent listing"), CancellationToken.None);
        Assert.True(banRes.Succeeded);

        var listingAfterBan = await db.Listings.SingleAsync();
        Assert.Equal(ListingStatuses.Rejected, listingAfterBan.Status);
        Assert.Equal("Account banned", listingAfterBan.ModerationNote);

        // DeleteMyAccountHandler soft-deletes seller's listings and photos
        var deleteHandler = SecurityHandlers.DeleteAccount(db, seller.Id, clock);
        var delRes = await deleteHandler.Handle(new DeleteMyAccountRequest("Password123!"), CancellationToken.None);
        Assert.True(delRes.Succeeded);

        Assert.True((await db.Listings.IgnoreQueryFilters().SingleAsync()).IsDeleted);
        Assert.All(await db.ListingPhotos.IgnoreQueryFilters().ToListAsync(), p => Assert.True(p.IsDeleted));
    }

    private static async Task<(User Seller, Category ParentCat, Category LeafCat, Category InactiveCat, District ActiveDist, District InactiveDist)> SeedBaseAsync(ApplicationDBContext db)
    {
        var seller = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Seller",
            Email = "seller@jadded.eg",
            PasswordHash = "hash",
            PhoneNumber = "+201012345678",
            Role = UserRoles.User,
            IsActive = true,
            IsEmailVerified = true,
            AccountType = UserAccountTypes.Individual,
        };
        var parentCat = new Category
        {
            Id = Guid.NewGuid(),
            NameAr = "أجهزة كبيرة",
            NameEn = "Large Appliances",
            Slug = "large-appliances",
            IsActive = true,
        };
        var leafCat = new Category
        {
            Id = Guid.NewGuid(),
            ParentId = parentCat.Id,
            NameAr = "ثلاجات",
            NameEn = "Refrigerators",
            Slug = "refrigerators",
            IsActive = true,
            MinAllowedPriceEgp = 1500m,
            AutoApproveMaxPriceEgp = 3000m,
            AttributeSchemaJson = "{\"fields\":[{\"key\":\"brand\",\"type\":\"string\",\"required\":true}]}",
        };
        var inactiveCat = new Category
        {
            Id = Guid.NewGuid(),
            ParentId = parentCat.Id,
            NameAr = "موقوف",
            NameEn = "Inactive",
            Slug = "inactive-cat",
            IsActive = false,
        };
        var gov = new Governorate
        {
            Id = Guid.NewGuid(),
            NameAr = "الإسكندرية",
            NameEn = "Alexandria",
            Slug = "alexandria",
            IsActive = true,
        };
        var activeDist = new District
        {
            Id = Guid.NewGuid(),
            GovernorateId = gov.Id,
            NameAr = "سموحة",
            NameEn = "Smouha",
            Slug = "smouha",
            IsActive = true,
        };
        var inactiveDist = new District
        {
            Id = Guid.NewGuid(),
            GovernorateId = gov.Id,
            NameAr = "برج العرب",
            NameEn = "Borg El Arab",
            Slug = "borg-el-arab",
            IsActive = false,
        };

        db.Users.Add(seller);
        db.Categories.AddRange(parentCat, leafCat, inactiveCat);
        db.Governorates.Add(gov);
        db.Districts.AddRange(activeDist, inactiveDist);
        await db.SaveChangesAsync();

        return (seller, parentCat, leafCat, inactiveCat, activeDist, inactiveDist);
    }

    private static CreateListingRequest BuildValidRequest(Guid sellerId, Guid categoryId, Guid districtId) =>
        new(
            categoryId,
            districtId,
            "Toshiba Refrigerator 16ft",
            "Clean working refrigerator used for 2 years in Smouha",
            2500m,
            true,
            ListingConditions.UsedGood,
            null,
            false,
            "{\"brand\":\"Toshiba\"}",
            MakePhotos(sellerId, 3));

    private static List<ListingPhotoInput> MakePhotos(Guid ownerId, int count) =>
        Enumerable.Range(0, count)
            .Select(i => new ListingPhotoInput(
                $"listings/{ownerId:N}/photo-{i}.jpg",
                $"https://cdn.jadded.eg/listings/{ownerId:N}/photo-{i}.jpg",
                "image/jpeg",
                1024,
                i == 0))
            .ToList();

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"create-listing-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class TestCurrentUser(Guid id, string email) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => email;
        public Guid? SessionId => null;
    }

    private sealed class EmptyHeaderAccessor : IRequestHeaderAccessor
    {
        public string? GetHeader(string name) => null;
        public void SetResponseHeader(string name, string value) { }
    }

    private sealed class NoOpAccessTokenStateCheck : IAccessTokenStateCheck
    {
        public Task<AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(AccessTokenState.Active);
        public Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(true);
        public void InvalidateUser(Guid userId) { }
    }

    private sealed class NoOpEmailSender : IEmailSender
    {
        public Task SendAsync(EmailMessage message, CancellationToken ct = default) => Task.CompletedTask;
        public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default) => Task.CompletedTask;
    }

    private sealed class NoOpListingNotificationDispatcher : IListingNotificationDispatcher
    {
        public Task NotifyListingTakenDownAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRestoredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingsRestoredAfterUnbanAsync(Guid sellerId, int restoredCount, int expiredCount, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken) => Task.CompletedTask;

        public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
