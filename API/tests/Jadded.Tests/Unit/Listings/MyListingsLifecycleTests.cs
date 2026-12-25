using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Categories;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Listings;

public sealed class MyListingsLifecycleTests
{
    [Fact]
    public async Task ListMyListingsHandler_FiltersByCallerStatusAndSearch_OrderedNewestFirst()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var (seller, otherSeller, cat, dist) = await SeedAsync(db, clock);

        var older = MakeListing(seller.Id, cat.Id, dist.Id, "Old Samsung Fridge", ListingStatuses.Approved, 5000m, clock.GetUtcNow().UtcDateTime.AddHours(-2));
        var newer = MakeListing(seller.Id, cat.Id, dist.Id, "New LG Washer", ListingStatuses.Sold, 7000m, clock.GetUtcNow().UtcDateTime);
        newer.SoldAt = clock.GetUtcNow().UtcDateTime;
        var other = MakeListing(otherSeller.Id, cat.Id, dist.Id, "Other Seller Item", ListingStatuses.Approved, 3000m, clock.GetUtcNow().UtcDateTime);

        db.Listings.AddRange(older, newer, other);
        await db.SaveChangesAsync();

        var handler = new ListMyListingsHandler(db, new TestCurrentUser(seller.Id, seller.Email, UserRoles.User), Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.PaidSettings(), clock);

        var allMine = await handler.Handle(new ListMyListingsRequest(), CancellationToken.None);
        Assert.True(allMine.Succeeded);
        Assert.Equal(2, allMine.Data!.Items.Count);
        Assert.Equal("New LG Washer", allMine.Data.Items[0].Title);
        Assert.NotNull(allMine.Data.Items[0].SoldAt);

        var soldOnly = await handler.Handle(new ListMyListingsRequest(Status: ListingStatuses.Sold), CancellationToken.None);
        Assert.Single(soldOnly.Data!.Items);
        Assert.Equal(newer.Id, soldOnly.Data.Items[0].Id);

        var search = await handler.Handle(new ListMyListingsRequest(Search: "Samsung"), CancellationToken.None);
        Assert.Single(search.Data!.Items);
        Assert.Equal(older.Id, search.Data.Items[0].Id);
    }

    [Fact]
    public async Task GetManagedListingHandler_AllowsOwnerAndAdmin_BlocksOthersAndReturns404ForMissing()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var (seller, otherSeller, cat, dist) = await SeedAsync(db, clock);

        var listing = MakeListing(seller.Id, cat.Id, dist.Id, "Toshiba Fridge 16ft", ListingStatuses.PendingReview, 4000m, clock.GetUtcNow().UtcDateTime);
        db.Listings.Add(listing);
        await db.SaveChangesAsync();

        var ownerRes = await new GetManagedListingHandler(db, new TestCurrentUser(seller.Id, seller.Email, UserRoles.User), clock)
            .Handle(new GetManagedListingRequest(listing.Id), CancellationToken.None);
        Assert.True(ownerRes.Succeeded);
        Assert.Equal(listing.Id, ownerRes.Data!.Id);

        var adminRes = await new GetManagedListingHandler(db, new TestCurrentUser(Guid.NewGuid(), "admin@jadded.eg", UserRoles.Admin), clock)
            .Handle(new GetManagedListingRequest(listing.Id), CancellationToken.None);
        Assert.True(adminRes.Succeeded);

        var forbiddenRes = await new GetManagedListingHandler(db, new TestCurrentUser(otherSeller.Id, otherSeller.Email, UserRoles.User), clock)
            .Handle(new GetManagedListingRequest(listing.Id), CancellationToken.None);
        Assert.False(forbiddenRes.Succeeded);
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenRes.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingForbidden, forbiddenRes.ErrorCode);

        var notFoundRes = await new GetManagedListingHandler(db, new TestCurrentUser(seller.Id, seller.Email, UserRoles.User), clock)
            .Handle(new GetManagedListingRequest(Guid.NewGuid()), CancellationToken.None);
        Assert.False(notFoundRes.Succeeded);
        Assert.Equal(HttpStatusCode.NotFound, notFoundRes.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingNotFound, notFoundRes.ErrorCode);
    }

    [Fact]
    public async Task UpdateListingHandler_PriceDropKeepsApproved_SubstantiveEditResetsPendingReview_AndBlocksSoldOrForeign()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var (seller, otherSeller, cat, dist) = await SeedAsync(db, clock);

        var approvedAt = clock.GetUtcNow().UtcDateTime.AddDays(-2);
        var expiresAt = approvedAt.AddDays(30);
        var listing = MakeListing(seller.Id, cat.Id, dist.Id, "Toshiba Fridge 16ft", ListingStatuses.Approved, 4000m, clock.GetUtcNow().UtcDateTime);
        listing.ApprovedAt = approvedAt;
        listing.ExpiresAt = expiresAt;
        listing.ModerationNote = "Looks good";
        db.Listings.Add(listing);
        await db.SaveChangesAsync();

        var photos = listing.Photos.Select(p => new ListingPhotoInput(p.StorageKey, p.Url, p.ContentType, p.SizeBytes, p.IsCover)).ToList();
        var handler = new UpdateListingHandler(db, new TestCurrentUser(seller.Id, seller.Email, UserRoles.User), clock, new Jadded.Tests.Unit.Subscriptions.FakeFileStorage());

        // Price drop (<= oldPrice, >= floor) + IsNegotiable/HasDelivery keeps Approved
        var priceDropRes = await handler.Handle(
            new UpdateListingRequest(listing.Id, cat.Id, dist.Id, listing.Title, listing.Description, 3500m, false, listing.Condition, null, true, listing.AttributesJson, photos),
            CancellationToken.None);
        Assert.True(priceDropRes.Succeeded);
        Assert.Equal(ListingStatuses.Approved, priceDropRes.Data!.Status);
        Assert.Equal(approvedAt, priceDropRes.Data.ApprovedAt);
        Assert.Equal(expiresAt, priceDropRes.Data.ExpiresAt);

        // Substantive change (title change + price increase) transitions back to PendingReview
        var substantiveRes = await handler.Handle(
            new UpdateListingRequest(listing.Id, cat.Id, dist.Id, "Toshiba Fridge 18ft", listing.Description, 4500m, false, listing.Condition, null, true, listing.AttributesJson, photos),
            CancellationToken.None);
        Assert.True(substantiveRes.Succeeded);
        Assert.Equal(ListingStatuses.PendingReview, substantiveRes.Data!.Status);
        Assert.Null(substantiveRes.Data.ApprovedAt);
        Assert.Null(substantiveRes.Data.ExpiresAt);

        // Foreign user -> 403 LISTING_FORBIDDEN
        var foreignRes = await new UpdateListingHandler(db, new TestCurrentUser(otherSeller.Id, otherSeller.Email, UserRoles.User), clock, new Jadded.Tests.Unit.Subscriptions.FakeFileStorage())
            .Handle(new UpdateListingRequest(listing.Id, cat.Id, dist.Id, "Hack", listing.Description, 3000m, false, listing.Condition, null, false, listing.AttributesJson, photos), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Forbidden, foreignRes.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingForbidden, foreignRes.ErrorCode);

        // Sold listing -> 409 LISTING_NOT_EDITABLE
        listing.Status = ListingStatuses.Sold;
        await db.SaveChangesAsync();
        var soldRes = await handler.Handle(
            new UpdateListingRequest(listing.Id, cat.Id, dist.Id, "Toshiba Fridge 18ft", listing.Description, 3000m, false, listing.Condition, null, false, listing.AttributesJson, photos),
            CancellationToken.None);
        Assert.Equal(HttpStatusCode.Conflict, soldRes.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingNotEditable, soldRes.ErrorCode);
    }

    [Fact]
    public async Task MarkSold_Resubmit_AndDelete_EnforceLifecycleTransitionsAndAuditLogs()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var (seller, _, cat, dist) = await SeedAsync(db, clock);
        var currentUser = new TestCurrentUser(seller.Id, seller.Email, UserRoles.User);

        var approved = MakeListing(seller.Id, cat.Id, dist.Id, "Approved Fridge", ListingStatuses.Approved, 4000m, clock.GetUtcNow().UtcDateTime);
        approved.IsFeatured = true;
        var revision = MakeListing(seller.Id, cat.Id, dist.Id, "Revision Fridge", ListingStatuses.NeedsRevision, 4000m, clock.GetUtcNow().UtcDateTime);
        revision.ModerationNote = "Add clearer photo";
        var suspended = MakeListing(seller.Id, cat.Id, dist.Id, "Suspended Fridge", ListingStatuses.SuspendedByReports, 4000m, clock.GetUtcNow().UtcDateTime);
        db.Listings.AddRange(approved, revision, suspended);
        await db.SaveChangesAsync();

        // MarkListingSoldHandler
        var markSoldHandler = new MarkListingSoldHandler(db, currentUser, clock);
        var soldOk = await markSoldHandler.Handle(new MarkListingSoldRequest(approved.Id), CancellationToken.None);
        Assert.True(soldOk.Succeeded);
        Assert.Equal(ListingStatuses.Sold, soldOk.Data!.Status);
        Assert.NotNull((await db.Listings.SingleAsync(x => x.Id == approved.Id)).SoldAt);
        Assert.False((await db.Listings.SingleAsync(x => x.Id == approved.Id)).IsFeatured);

        var soldInvalid = await markSoldHandler.Handle(new MarkListingSoldRequest(revision.Id), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Conflict, soldInvalid.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingNotMarkableSold, soldInvalid.ErrorCode);

        // ResubmitListingHandler
        var resubmitHandler = new ResubmitListingHandler(db, currentUser, Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.QuotaProvider(db, clock: clock), clock);
        var resubmitOk = await resubmitHandler.Handle(new ResubmitListingRequest(revision.Id), CancellationToken.None);
        Assert.True(resubmitOk.Succeeded);
        Assert.Equal(ListingStatuses.PendingReview, resubmitOk.Data!.Status);
        Assert.Null(resubmitOk.Data.ModerationNote);

        var resubmitInvalid = await resubmitHandler.Handle(new ResubmitListingRequest(approved.Id), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Conflict, resubmitInvalid.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingNotResubmittable, resubmitInvalid.ErrorCode);

        // DeleteListingHandler
        var deleteHandler = new DeleteListingHandler(db, currentUser, clock);
        var deleteSuspended = await deleteHandler.Handle(new DeleteListingRequest(suspended.Id), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Conflict, deleteSuspended.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingUnderReviewCannotDelete, deleteSuspended.ErrorCode);

        var deleteOk = await deleteHandler.Handle(new DeleteListingRequest(approved.Id), CancellationToken.None);
        Assert.True(deleteOk.Succeeded);
        Assert.Equal(HttpStatusCode.NoContent, deleteOk.StatusCode);
        Assert.True((await db.Listings.IgnoreQueryFilters().SingleAsync(x => x.Id == approved.Id)).IsDeleted);

        var actions = await db.AuditLogs.Select(x => x.Action).ToListAsync();
        Assert.Contains("LISTING_MARKED_SOLD", actions);
        Assert.Contains("LISTING_RESUBMITTED", actions);
        Assert.Contains("LISTING_DELETED", actions);
    }

    [Fact]
    public async Task SellerFacingDtos_ExposeRejectionSource_ToTheOwner()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var (seller, _, cat, dist) = await SeedAsync(db, clock);
        var currentUser = new TestCurrentUser(seller.Id, seller.Email, UserRoles.User);

        var rejected = MakeListing(seller.Id, cat.Id, dist.Id, "Rejected Fridge", ListingStatuses.Rejected, 4000m, clock.GetUtcNow().UtcDateTime);
        rejected.RejectionSource = ListingRejectionSources.Reports;
        rejected.ModerationNote = "Reported as fake";
        db.Listings.Add(rejected);
        await db.SaveChangesAsync();

        var list = await new ListMyListingsHandler(db, currentUser, Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.PaidSettings(), clock)
            .Handle(new ListMyListingsRequest(), CancellationToken.None);
        Assert.Equal(ListingRejectionSources.Reports, Assert.Single(list.Data!.Items).RejectionSource);

        var detail = await new GetManagedListingHandler(db, currentUser, clock)
            .Handle(new GetManagedListingRequest(rejected.Id), CancellationToken.None);
        Assert.Equal(ListingRejectionSources.Reports, detail.Data!.RejectionSource);
        Assert.Equal("Reported as fake", detail.Data.ModerationNote);
    }

    [Theory]
    [InlineData(typeof(PublicListingSummaryDto))]
    [InlineData(typeof(PublicListingDetailDto))]
    public void PublicDtos_NeverExposeModerationFields(Type publicDto)
    {
        Assert.Null(publicDto.GetProperty("ModerationNote"));
        Assert.Null(publicDto.GetProperty("RejectionSource"));
    }

    private static async Task<(User Seller, User OtherSeller, Category Cat, District Dist)> SeedAsync(ApplicationDBContext db, FakeTimeProvider clock)
    {
        var seller = new User { Id = Guid.NewGuid(), FullName = "Seller", Email = "seller@jadded.eg", PhoneNumber = "+201012345678", Role = UserRoles.User, IsActive = true, IsEmailVerified = true };
        var otherSeller = new User { Id = Guid.NewGuid(), FullName = "Other", Email = "other@jadded.eg", PhoneNumber = "+201112345678", Role = UserRoles.User, IsActive = true, IsEmailVerified = true };
        var parentCat = new Category { Id = Guid.NewGuid(), NameAr = "أجهزة", NameEn = "Appliances", Slug = "appliances", IsActive = true };
        var cat = new Category { Id = Guid.NewGuid(), ParentId = parentCat.Id, NameAr = "ثلاجات", NameEn = "Refrigerators", Slug = "refrigerators", IsActive = true, MinAllowedPriceEgp = 1500m, AttributeSchemaJson = "{\"fields\":[{\"key\":\"brand\",\"type\":\"string\",\"required\":true}]}" };
        var gov = new Governorate { Id = Guid.NewGuid(), NameAr = "الإسكندرية", NameEn = "Alexandria", Slug = "alexandria", IsActive = true };
        var dist = new District { Id = Guid.NewGuid(), GovernorateId = gov.Id, NameAr = "سموحة", NameEn = "Smouha", Slug = "smouha", IsActive = true };

        db.Users.AddRange(seller, otherSeller);
        db.Categories.AddRange(parentCat, cat);
        db.Governorates.Add(gov);
        db.Districts.Add(dist);
        await db.SaveChangesAsync();
        return (seller, otherSeller, cat, dist);
    }

    private static Listing MakeListing(Guid sellerId, Guid categoryId, Guid districtId, string title, string status, decimal price, DateTime createdAt)
    {
        var id = Guid.NewGuid();
        var listing = new Listing
        {
            Id = id,
            SellerId = sellerId,
            CategoryId = categoryId,
            GovernorateId = Guid.NewGuid(),
            DistrictId = districtId,
            Title = title,
            Description = "Clean working appliance in Smouha Alexandria",
            PriceEgp = price,
            IsNegotiable = true,
            Condition = ListingConditions.UsedGood,
            Status = status,
            AttributesJson = "{\"brand\":\"Toshiba\"}",
            CreatedAt = createdAt,
            UpdatedAt = createdAt,
        };
        for (var i = 0; i < 3; i++)
        {
            listing.Photos.Add(new ListingPhoto
            {
                Id = Guid.NewGuid(),
                ListingId = id,
                StorageKey = $"listings/{sellerId:N}/photo-{id:N}-{i}.jpg",
                Url = $"https://cdn.jadded.eg/listings/{sellerId:N}/photo-{id:N}-{i}.jpg",
                ContentType = "image/jpeg",
                SizeBytes = 1024,
                SortOrder = i,
                IsCover = i == 0,
                CreatedAt = createdAt,
                UpdatedAt = createdAt,
            });
        }
        return listing;
    }

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"my-listings-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class TestCurrentUser(Guid id, string email, string role) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => email;
        public string Role => role;
        public Guid? SessionId => null;
    }
}
