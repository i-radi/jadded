using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminModeration;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Categories;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.AdminModeration;

public sealed class AdminModerationTests
{
    [Fact]
    public async Task ListModerationQueuePagedHandler_DefaultsToPendingReviewFifo_AndSupportsFilters()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var (seller, cat1, cat2, dist) = await SeedAsync(db);

        var olderPending = MakeListing(seller.Id, cat1.Id, dist.Id, "Older Pending", ListingStatuses.PendingReview, clock.GetUtcNow().UtcDateTime.AddHours(-3));
        var newerPending = MakeListing(seller.Id, cat2.Id, dist.Id, "Newer Pending", ListingStatuses.PendingReview, clock.GetUtcNow().UtcDateTime.AddHours(-1));
        var approved = MakeListing(seller.Id, cat1.Id, dist.Id, "Already Approved", ListingStatuses.Approved, clock.GetUtcNow().UtcDateTime.AddHours(-5));
        db.Listings.AddRange(newerPending, approved, olderPending);
        await db.SaveChangesAsync();

        var handler = new ListModerationQueuePagedHandler(db, Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.PaidSettings(), clock);

        // Default: PendingReview only, FIFO (CreatedAt ASC)
        var defaultRes = await handler.Handle(new ListModerationQueuePagedRequest(1, 20, null, null, null, null), CancellationToken.None);
        Assert.True(defaultRes.Succeeded);
        Assert.Equal(2, defaultRes.Data!.Items.Count);
        Assert.Equal("Older Pending", defaultRes.Data.Items[0].Title);
        Assert.Equal("Newer Pending", defaultRes.Data.Items[1].Title);

        // Filter by status=Approved
        var approvedRes = await handler.Handle(
            new ListModerationQueuePagedRequest(1, 20, null, null, null, [new ColumnFilterRule { Field = "status", Operator = "eq", Value = ListingStatuses.Approved }]),
            CancellationToken.None);
        Assert.Single(approvedRes.Data!.Items);
        Assert.Equal("Already Approved", approvedRes.Data.Items[0].Title);

        // Filter by categoryId
        var catRes = await handler.Handle(
            new ListModerationQueuePagedRequest(1, 20, null, null, null, [new ColumnFilterRule { Field = "categoryId", Operator = "eq", Value = cat2.Id.ToString() }]),
            CancellationToken.None);
        Assert.Single(catRes.Data!.Items);
        Assert.Equal("Newer Pending", catRes.Data.Items[0].Title);
    }

    [Fact]
    public async Task ApproveListingHandler_ApprovesPending_SetsExpiry_LogsAndNotifies_AndGuardsStatus()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        await using var db = CreateInMemoryDb();
        var (seller, cat1, _, dist) = await SeedAsync(db);

        var pending = MakeListing(seller.Id, cat1.Id, dist.Id, "Pending Fridge", ListingStatuses.PendingReview, now.AddHours(-1));
        var sold = MakeListing(seller.Id, cat1.Id, dist.Id, "Sold Fridge", ListingStatuses.Sold, now.AddHours(-2));
        db.Listings.AddRange(pending, sold);
        await db.SaveChangesAsync();

        var notifier = new SpyNotifier();
        var handler = new ApproveListingHandler(
            db,
            new TestCurrentUser(Guid.NewGuid(), "admin@jadded.eg", UserRoles.Admin),
            Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.QuotaProvider(db),
            notifier,
            clock,
            NullLogger<ApproveListingHandler>.Instance);

        var ok = await handler.Handle(new ApproveListingRequest(pending.Id, "Clean photos"), CancellationToken.None);
        Assert.True(ok.Succeeded);
        Assert.Equal(ListingStatuses.Approved, ok.Data!.Status);
        Assert.Equal(now, ok.Data.ApprovedAt);
        Assert.Equal(now.AddDays(30), ok.Data.ExpiresAt);
        Assert.Contains("LISTING_APPROVED", await db.AuditLogs.Select(x => x.Action).ToListAsync());
        Assert.Single(notifier.Approved);

        var conflict = await handler.Handle(new ApproveListingRequest(sold.Id, null), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Conflict, conflict.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingNotModeratable, conflict.ErrorCode);

        var missing = await handler.Handle(new ApproveListingRequest(Guid.NewGuid(), null), CancellationToken.None);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingNotFound, missing.ErrorCode);
    }

    [Fact]
    public async Task RequestListingRevisionHandler_EnforcesNote_TransitionsToNeedsRevision_AndNotifies()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        await using var db = CreateInMemoryDb();
        var (seller, cat1, _, dist) = await SeedAsync(db);

        var pending = MakeListing(seller.Id, cat1.Id, dist.Id, "Blurry Fridge", ListingStatuses.PendingReview, now);
        pending.ApprovedAt = now.AddDays(-1);
        pending.ExpiresAt = now.AddDays(29);
        db.Listings.Add(pending);
        await db.SaveChangesAsync();

        var notifier = new SpyNotifier();
        var handler = new RequestListingRevisionHandler(
            db,
            new TestCurrentUser(Guid.NewGuid(), "admin@jadded.eg", UserRoles.Admin),
            notifier,
            clock,
            NullLogger<RequestListingRevisionHandler>.Instance);

        var badNote = await handler.Handle(new RequestListingRevisionRequest(pending.Id, "abc"), CancellationToken.None);
        Assert.Equal((HttpStatusCode)422, badNote.StatusCode);
        Assert.Equal(ApiErrorCodes.ModerationNoteRequired, badNote.ErrorCode);

        var ok = await handler.Handle(new RequestListingRevisionRequest(pending.Id, "Please add clearer photos"), CancellationToken.None);
        Assert.True(ok.Succeeded);
        Assert.Equal(ListingStatuses.NeedsRevision, ok.Data!.Status);
        Assert.Equal("Please add clearer photos", ok.Data.ModerationNote);
        Assert.Null(ok.Data.ApprovedAt);
        Assert.Null(ok.Data.ExpiresAt);
        Assert.Contains("LISTING_NEEDS_REVISION", await db.AuditLogs.Select(x => x.Action).ToListAsync());
        Assert.Single(notifier.NeedsRevision);
    }

    [Fact]
    public async Task RejectListingHandler_EnforcesNote_ClearsFeatured_LogsAndNotifies()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        await using var db = CreateInMemoryDb();
        var (seller, cat1, _, dist) = await SeedAsync(db);

        var pending = MakeListing(seller.Id, cat1.Id, dist.Id, "Prohibited Item", ListingStatuses.PendingReview, now);
        pending.IsFeatured = true;
        db.Listings.Add(pending);
        await db.SaveChangesAsync();

        var notifier = new SpyNotifier();
        var handler = new RejectListingHandler(
            db,
            new TestCurrentUser(Guid.NewGuid(), "admin@jadded.eg", UserRoles.Admin),
            notifier,
            clock,
            NullLogger<RejectListingHandler>.Instance);

        var badNote = await handler.Handle(new RejectListingRequest(pending.Id, "  "), CancellationToken.None);
        Assert.Equal((HttpStatusCode)422, badNote.StatusCode);
        Assert.Equal(ApiErrorCodes.ModerationNoteRequired, badNote.ErrorCode);

        var ok = await handler.Handle(new RejectListingRequest(pending.Id, "Prohibited item policy"), CancellationToken.None);
        Assert.True(ok.Succeeded);
        Assert.Equal(ListingStatuses.Rejected, ok.Data!.Status);
        Assert.False((await db.Listings.SingleAsync(x => x.Id == pending.Id)).IsFeatured);
        Assert.Contains("LISTING_REJECTED", await db.AuditLogs.Select(x => x.Action).ToListAsync());
        Assert.Single(notifier.Rejected);
    }

    private static async Task<(User Seller, Category Cat1, Category Cat2, District Dist)> SeedAsync(ApplicationDBContext db)
    {
        var seller = new User { Id = Guid.NewGuid(), FullName = "Seller", Email = "seller@jadded.eg", PhoneNumber = "+201012345678", Role = UserRoles.User, IsActive = true, IsEmailVerified = true };
        var parent = new Category { Id = Guid.NewGuid(), NameAr = "أجهزة", NameEn = "Appliances", Slug = "appliances", IsActive = true };
        var cat1 = new Category { Id = Guid.NewGuid(), ParentId = parent.Id, NameAr = "ثلاجات", NameEn = "Refrigerators", Slug = "refrigerators", IsActive = true };
        var cat2 = new Category { Id = Guid.NewGuid(), ParentId = parent.Id, NameAr = "غسالات", NameEn = "Washers", Slug = "washers", IsActive = true };
        var gov = new Governorate { Id = Guid.NewGuid(), NameAr = "الإسكندرية", NameEn = "Alexandria", Slug = "alexandria", IsActive = true };
        var dist = new District { Id = Guid.NewGuid(), GovernorateId = gov.Id, NameAr = "سموحة", NameEn = "Smouha", Slug = "smouha", IsActive = true };

        db.Users.Add(seller);
        db.Categories.AddRange(parent, cat1, cat2);
        db.Governorates.Add(gov);
        db.Districts.Add(dist);
        await db.SaveChangesAsync();
        return (seller, cat1, cat2, dist);
    }

    private static Listing MakeListing(Guid sellerId, Guid categoryId, Guid districtId, string title, string status, DateTime createdAt) => new()
    {
        Id = Guid.NewGuid(),
        SellerId = sellerId,
        CategoryId = categoryId,
        GovernorateId = Guid.NewGuid(),
        DistrictId = districtId,
        Title = title,
        Description = "Clean working appliance in Smouha Alexandria",
        PriceEgp = 4000m,
        Condition = ListingConditions.UsedGood,
        Status = status,
        AttributesJson = "{}",
        CreatedAt = createdAt,
        UpdatedAt = createdAt,
    };

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"admin-mod-{Guid.NewGuid():N}")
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

    private sealed class SpyNotifier : IListingNotificationDispatcher
    {
        public Task NotifyListingTakenDownAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRestoredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingsRestoredAfterUnbanAsync(Guid sellerId, int restoredCount, int expiredCount, CancellationToken cancellationToken) => Task.CompletedTask;
        public List<Guid> Approved { get; } = [];
        public List<Guid> NeedsRevision { get; } = [];
        public List<Guid> Rejected { get; } = [];

        public Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken) => Task.CompletedTask;

        public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken)
        {
            Approved.Add(listingId);
            return Task.CompletedTask;
        }
        public Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken)
        {
            NeedsRevision.Add(listingId);
            return Task.CompletedTask;
        }
        public Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken)
        {
            Rejected.Add(listingId);
            return Task.CompletedTask;
        }
        public Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
