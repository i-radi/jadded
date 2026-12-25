using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Categories;
using Jadded.Domain.Geo;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Listings;

public sealed class ModerationPolicyTests
{
    [Fact]
    public void Evaluate_EnforcesAllModerationMatrixBranches()
    {
        var forceReviewCat = new Category { ForceAdminReview = true, AutoApproveMaxPriceEgp = 3000m };
        var forceDecision = ListingModerationPolicy.Evaluate(forceReviewCat, 500m, isVerifiedMerchant: true, isEstablishedSeller: true);
        Assert.Equal(ListingStatuses.PendingReview, forceDecision.Status);
        Assert.False(forceDecision.AutoApproved);
        Assert.Equal("category_force_review", forceDecision.Reason);

        var normalCat = new Category { ForceAdminReview = false, AutoApproveMaxPriceEgp = 3000m };
        var firstListingDecision = ListingModerationPolicy.Evaluate(normalCat, 1500m, isVerifiedMerchant: false, isEstablishedSeller: false);
        Assert.Equal(ListingStatuses.PendingReview, firstListingDecision.Status);
        Assert.Equal("first_listing", firstListingDecision.Reason);

        var zeroCapCat = new Category { ForceAdminReview = false, AutoApproveMaxPriceEgp = 0m };
        Assert.Equal("price_above_auto_approve_cap", ListingModerationPolicy.Evaluate(zeroCapCat, 500m, true, true).Reason);
        Assert.Equal("price_above_auto_approve_cap", ListingModerationPolicy.Evaluate(normalCat, 3001m, true, true).Reason);

        var establishedOk = ListingModerationPolicy.Evaluate(normalCat, 3000m, isVerifiedMerchant: false, isEstablishedSeller: true);
        Assert.Equal(ListingStatuses.Approved, establishedOk.Status);
        Assert.True(establishedOk.AutoApproved);
        Assert.Equal("auto_approved", establishedOk.Reason);

        var merchantOk = ListingModerationPolicy.Evaluate(normalCat, 2000m, isVerifiedMerchant: true, isEstablishedSeller: false);
        Assert.Equal(ListingStatuses.Approved, merchantOk.Status);
        Assert.True(merchantOk.AutoApproved);
    }

    [Fact]
    public async Task IsEstablishedSellerAsync_CountsOnlyApprovedSoldExpiredWithApprovedAt_AndRespectsExclusion()
    {
        await using var db = CreateInMemoryDb();
        var sellerId = Guid.NewGuid();
        var approvedId = Guid.NewGuid();
        var rejectedId = Guid.NewGuid();
        var suspendedId = Guid.NewGuid();
        var now = DateTime.UtcNow;

        db.Listings.AddRange(
            new Listing { Id = rejectedId, SellerId = sellerId, Status = ListingStatuses.Rejected, ApprovedAt = now },
            new Listing { Id = suspendedId, SellerId = sellerId, Status = ListingStatuses.SuspendedByReports, ApprovedAt = now },
            new Listing { Id = Guid.NewGuid(), SellerId = sellerId, Status = ListingStatuses.PendingReview, ApprovedAt = null });
        await db.SaveChangesAsync();

        Assert.False(await ListingModerationPolicy.IsEstablishedSellerAsync(db, sellerId, null, CancellationToken.None));

        db.Listings.Add(new Listing { Id = approvedId, SellerId = sellerId, Status = ListingStatuses.Sold, ApprovedAt = now });
        await db.SaveChangesAsync();

        Assert.True(await ListingModerationPolicy.IsEstablishedSellerAsync(db, sellerId, null, CancellationToken.None));
        Assert.False(await ListingModerationPolicy.IsEstablishedSellerAsync(db, sellerId, approvedId, CancellationToken.None));
    }

    [Fact]
    public async Task CreateListingHandler_AutoApprovesEstablishedSellerLowPriceListing_AndNotifies()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var (seller, cat, dist) = await SeedAsync(db);

        // Prior Sold listing with ApprovedAt qualifies seller as established without consuming active quota
        db.Listings.Add(new Listing
        {
            Id = Guid.NewGuid(),
            SellerId = seller.Id,
            CategoryId = cat.Id,
            GovernorateId = dist.GovernorateId,
            DistrictId = dist.Id,
            Title = "Prior Sold Fridge",
            Description = "Sold appliance listing",
            PriceEgp = 2500m,
            Condition = ListingConditions.UsedGood,
            Status = ListingStatuses.Sold,
            ApprovedAt = clock.GetUtcNow().UtcDateTime.AddDays(-10),
            AttributesJson = "{\"brand\":\"Toshiba\"}",
        });
        await db.SaveChangesAsync();

        var notifier = new SpyListingNotifier();
        var handler = new CreateListingHandler(
            db,
            new TestCurrentUser(seller.Id, seller.Email),
            Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.QuotaProvider(db),
            new Jadded.Tests.Unit.Subscriptions.FakeAppSettingsStore(),
            notifier,
            new EmptyHeaderAccessor(),
            clock,
            NullLogger<CreateListingHandler>.Instance, new Jadded.Tests.Unit.Subscriptions.FakeFileStorage());

        var res = await handler.Handle(
            new CreateListingRequest(
                cat.Id,
                dist.Id,
                "Toshiba Fridge 16ft",
                "Clean working refrigerator in Smouha",
                2500m,
                true,
                ListingConditions.UsedGood,
                null,
                false,
                "{\"brand\":\"Toshiba\"}",
                MakePhotos(seller.Id, 3)),
            CancellationToken.None);

        Assert.True(res.Succeeded);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        Assert.Equal(ListingStatuses.Approved, res.Data!.Status);
        Assert.NotNull(res.Data.ApprovedAt);
        Assert.Equal(res.Data.ApprovedAt!.Value.AddDays(30), res.Data.ExpiresAt);
        Assert.Contains("LISTING_AUTO_APPROVED", await db.AuditLogs.Select(x => x.Action).ToListAsync());
        Assert.Single(notifier.ApprovedListingIds);
        Assert.Equal(res.Data.Id, notifier.ApprovedListingIds[0]);
    }

    [Fact]
    public async Task UpdateListingHandler_SubstantiveEditOnOnlyApprovedListing_TransitionsToPendingReview()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        await using var db = CreateInMemoryDb();
        var (seller, cat, dist) = await SeedAsync(db);

        var listing = new Listing
        {
            Id = Guid.NewGuid(),
            SellerId = seller.Id,
            CategoryId = cat.Id,
            GovernorateId = dist.GovernorateId,
            DistrictId = dist.Id,
            Title = "Toshiba Fridge 16ft",
            Description = "Clean working refrigerator in Smouha",
            PriceEgp = 2000m,
            Condition = ListingConditions.UsedGood,
            Status = ListingStatuses.Approved,
            ApprovedAt = now.AddDays(-1),
            ExpiresAt = now.AddDays(29),
            AttributesJson = "{\"brand\":\"Toshiba\"}",
        };
        var photos = MakePhotos(seller.Id, 3);
        for (var i = 0; i < photos.Count; i++)
        {
            listing.Photos.Add(new ListingPhoto
            {
                Id = Guid.NewGuid(),
                ListingId = listing.Id,
                StorageKey = photos[i].StorageKey,
                Url = photos[i].Url,
                ContentType = photos[i].ContentType,
                SizeBytes = photos[i].SizeBytes,
                SortOrder = i,
                IsCover = photos[i].IsCover,
            });
        }
        db.Listings.Add(listing);
        await db.SaveChangesAsync();

        var handler = new UpdateListingHandler(db, new TestCurrentUser(seller.Id, seller.Email), clock, new Jadded.Tests.Unit.Subscriptions.FakeFileStorage());
        var res = await handler.Handle(
            new UpdateListingRequest(
                listing.Id,
                cat.Id,
                dist.Id,
                "Toshiba Fridge 18ft Updated",
                listing.Description,
                2500m,
                false,
                listing.Condition,
                null,
                false,
                listing.AttributesJson,
                photos),
            CancellationToken.None);

        Assert.True(res.Succeeded);
        Assert.Equal(ListingStatuses.PendingReview, res.Data!.Status);
        Assert.Null(res.Data.ApprovedAt);
        Assert.Null(res.Data.ExpiresAt);
    }

    private static async Task<(User Seller, Category Cat, District Dist)> SeedAsync(ApplicationDBContext db)
    {
        var seller = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Seller",
            Email = "seller@jadded.eg",
            PhoneNumber = "+201012345678",
            Role = UserRoles.User,
            IsActive = true,
            IsEmailVerified = true,
        };
        var parentCat = new Category { Id = Guid.NewGuid(), NameAr = "أجهزة", NameEn = "Appliances", Slug = "appliances", IsActive = true };
        var cat = new Category
        {
            Id = Guid.NewGuid(),
            ParentId = parentCat.Id,
            NameAr = "ثلاجات",
            NameEn = "Refrigerators",
            Slug = "refrigerators",
            IsActive = true,
            MinAllowedPriceEgp = 1500m,
            AutoApproveMaxPriceEgp = 3000m,
            ForceAdminReview = false,
            AttributeSchemaJson = "{\"fields\":[{\"key\":\"brand\",\"type\":\"string\",\"required\":true}]}",
        };
        var gov = new Governorate { Id = Guid.NewGuid(), NameAr = "الإسكندرية", NameEn = "Alexandria", Slug = "alexandria", IsActive = true };
        var dist = new District { Id = Guid.NewGuid(), GovernorateId = gov.Id, NameAr = "سموحة", NameEn = "Smouha", Slug = "smouha", IsActive = true };

        db.Users.Add(seller);
        db.Categories.AddRange(parentCat, cat);
        db.Governorates.Add(gov);
        db.Districts.Add(dist);
        await db.SaveChangesAsync();
        return (seller, cat, dist);
    }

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
            .UseInMemoryDatabase($"mod-policy-{Guid.NewGuid():N}")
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

    private sealed class SpyListingNotifier : IListingNotificationDispatcher
    {
        public Task NotifyListingTakenDownAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRestoredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingsRestoredAfterUnbanAsync(Guid sellerId, int restoredCount, int expiredCount, CancellationToken cancellationToken) => Task.CompletedTask;
        public List<Guid> ApprovedListingIds { get; } = [];
        public Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken) => Task.CompletedTask;

        public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken)
        {
            ApprovedListingIds.Add(listingId);
            return Task.CompletedTask;
        }
        public Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
