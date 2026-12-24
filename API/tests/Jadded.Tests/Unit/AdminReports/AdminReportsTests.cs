using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminReports;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.AdminReports;

public sealed class AdminReportsTests
{
    [Fact]
    public async Task ListAdminReportsPagedHandler_OrdersNewestFirstWithOpenCount_AndFiltersByStatusAndReason()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        await using var db = CreateInMemoryDb();

        var seller = new User { Id = Guid.NewGuid(), FullName = "Seller", Email = "seller@jadded.eg", Role = UserRoles.User, IsActive = true, IsEmailVerified = true };
        var reporter1 = new User { Id = Guid.NewGuid(), FullName = "Buyer 1", Email = "b1@jadded.eg", Role = UserRoles.User, IsActive = true, IsEmailVerified = true };
        var reporter2 = new User { Id = Guid.NewGuid(), FullName = "Buyer 2", Email = "b2@jadded.eg", Role = UserRoles.User, IsActive = true, IsEmailVerified = true };
        var listing = MakeListing(seller.Id, ListingStatuses.Approved, now.AddDays(10));

        db.Users.AddRange(seller, reporter1, reporter2);
        db.Listings.Add(listing);
        db.ListingReports.AddRange(
            new ListingReport { Id = Guid.NewGuid(), ListingId = listing.Id, ReporterId = reporter1.Id, Reason = ListingReportReasons.FakePrice, Status = ListingReportStatuses.Open, CreatedAt = now.AddHours(-2), UpdatedAt = now.AddHours(-2) },
            new ListingReport { Id = Guid.NewGuid(), ListingId = listing.Id, ReporterId = reporter2.Id, Reason = ListingReportReasons.Scam, Status = ListingReportStatuses.Dismissed, CreatedAt = now.AddHours(-1), UpdatedAt = now.AddHours(-1) });
        await db.SaveChangesAsync();

        var handler = new ListAdminReportsPagedHandler(db);
        var allRes = await handler.Handle(new ListAdminReportsPagedRequest(1, 20, null, null, null, null), CancellationToken.None);
        Assert.True(allRes.Succeeded);
        Assert.Equal(2, allRes.Data!.Items.Count);
        Assert.Equal(ListingReportReasons.Scam, allRes.Data.Items[0].Reason);
        Assert.Equal(1, allRes.Data.Items[0].OpenReportsCount);

        var openRes = await handler.Handle(
            new ListAdminReportsPagedRequest(1, 20, null, null, null, [new ColumnFilterRule { Field = "status", Operator = "eq", Value = ListingReportStatuses.Open }]),
            CancellationToken.None);
        Assert.Single(openRes.Data!.Items);
        Assert.Equal(ListingReportReasons.FakePrice, openRes.Data.Items[0].Reason);

        var reasonRes = await handler.Handle(
            new ListAdminReportsPagedRequest(1, 20, null, null, null, [new ColumnFilterRule { Field = "reason", Operator = "eq", Value = ListingReportReasons.Scam }]),
            CancellationToken.None);
        Assert.Single(reasonRes.Data!.Items);
    }

    [Fact]
    public async Task UpholdListingReportsHandler_ValidatesNoteAndOpenReports_MarksUpheldRejectsListingAndNotifies()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        await using var db = CreateInMemoryDb();
        var adminId = Guid.NewGuid();
        var sellerId = Guid.NewGuid();
        var listing = MakeListing(sellerId, ListingStatuses.SuspendedByReports, now.AddDays(10));
        listing.IsFeatured = true;
        var emptyListing = MakeListing(sellerId, ListingStatuses.Approved, now.AddDays(10));

        db.Listings.AddRange(listing, emptyListing);
        db.ListingReports.AddRange(
            new ListingReport { Id = Guid.NewGuid(), ListingId = listing.Id, ReporterId = Guid.NewGuid(), Reason = ListingReportReasons.Scam, Status = ListingReportStatuses.Open },
            new ListingReport { Id = Guid.NewGuid(), ListingId = listing.Id, ReporterId = Guid.NewGuid(), Reason = ListingReportReasons.FakePrice, Status = ListingReportStatuses.Open });
        await db.SaveChangesAsync();

        var notifier = new SpyNotifier();
        var handler = new UpholdListingReportsHandler(db, new TestCurrentUser(adminId), notifier, clock, NullLogger<UpholdListingReportsHandler>.Instance);

        // Short note -> 422 MODERATION_NOTE_REQUIRED
        var badNote = await handler.Handle(new UpholdListingReportsRequest(listing.Id, "bad"), CancellationToken.None);
        Assert.Equal((HttpStatusCode)422, badNote.StatusCode);
        Assert.Equal(ApiErrorCodes.ModerationNoteRequired, badNote.ErrorCode);

        // No open reports -> 409 NO_OPEN_REPORTS
        var noOpen = await handler.Handle(new UpholdListingReportsRequest(emptyListing.Id, "Confirmed policy violation"), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Conflict, noOpen.StatusCode);
        Assert.Equal(ApiErrorCodes.NoOpenReports, noOpen.ErrorCode);

        // Uphold succeeds -> all open reports Upheld, listing Rejected, IsFeatured false, audit log + notification
        var ok = await handler.Handle(new UpholdListingReportsRequest(listing.Id, "Confirmed scam listing"), CancellationToken.None);
        Assert.True(ok.Succeeded);
        Assert.Equal(2, ok.Data!.ResolvedCount);
        Assert.Equal(ListingStatuses.Rejected, ok.Data.ListingStatus);

        var savedListing = await db.Listings.SingleAsync(x => x.Id == listing.Id);
        Assert.Equal(ListingStatuses.Rejected, savedListing.Status);
        Assert.False(savedListing.IsFeatured);
        Assert.All(await db.ListingReports.Where(r => r.ListingId == listing.Id).ToListAsync(), r => Assert.Equal(ListingReportStatuses.Upheld, r.Status));
        Assert.Contains("REPORTS_UPHELD", await db.AuditLogs.Select(x => x.Action).ToListAsync());
        Assert.Single(notifier.Rejected);
    }

    [Fact]
    public async Task DismissListingReportsHandler_RestoresFutureApproved_ExpiresPastDue_AndGuardsNoOpenReports()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        await using var db = CreateInMemoryDb();
        var adminId = Guid.NewGuid();
        var sellerId = Guid.NewGuid();

        var futureExpiry = now.AddDays(12);
        var futureSuspended = MakeListing(sellerId, ListingStatuses.SuspendedByReports, futureExpiry);
        var pastSuspended = MakeListing(sellerId, ListingStatuses.SuspendedByReports, now.AddMinutes(-5));
        var noReports = MakeListing(sellerId, ListingStatuses.Approved, futureExpiry);

        db.Listings.AddRange(futureSuspended, pastSuspended, noReports);
        db.ListingReports.AddRange(
            new ListingReport { Id = Guid.NewGuid(), ListingId = futureSuspended.Id, ReporterId = Guid.NewGuid(), Reason = ListingReportReasons.FakePrice, Status = ListingReportStatuses.Open },
            new ListingReport { Id = Guid.NewGuid(), ListingId = pastSuspended.Id, ReporterId = Guid.NewGuid(), Reason = ListingReportReasons.AlreadySold, Status = ListingReportStatuses.Open });
        await db.SaveChangesAsync();

        var handler = new DismissListingReportsHandler(db, new TestCurrentUser(adminId), new SpyNotifier(), clock);

        // No open reports -> 409 NO_OPEN_REPORTS
        var noOpen = await handler.Handle(new DismissListingReportsRequest(noReports.Id, "No issue"), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Conflict, noOpen.StatusCode);
        Assert.Equal(ApiErrorCodes.NoOpenReports, noOpen.ErrorCode);

        // Future ExpiresAt -> restored to Approved preserving ExpiresAt
        var futureRes = await handler.Handle(new DismissListingReportsRequest(futureSuspended.Id, "False alarm"), CancellationToken.None);
        Assert.True(futureRes.Succeeded);
        Assert.Equal(ListingStatuses.Approved, futureRes.Data!.ListingStatus);
        Assert.Equal(futureExpiry, (await db.Listings.SingleAsync(x => x.Id == futureSuspended.Id)).ExpiresAt);

        // Past ExpiresAt <= now -> transitions to Expired
        var pastRes = await handler.Handle(new DismissListingReportsRequest(pastSuspended.Id, "Expired anyway"), CancellationToken.None);
        Assert.True(pastRes.Succeeded);
        Assert.Equal(ListingStatuses.Expired, pastRes.Data!.ListingStatus);
        Assert.Equal(2, await db.AuditLogs.CountAsync(x => x.Action == "REPORTS_DISMISSED"));
    }

    private static Listing MakeListing(Guid sellerId, string status, DateTime expiresAt) => new()
    {
        Id = Guid.NewGuid(),
        SellerId = sellerId,
        CategoryId = Guid.NewGuid(),
        GovernorateId = Guid.NewGuid(),
        DistrictId = Guid.NewGuid(),
        Title = "Reported Appliance",
        Description = "Clean working appliance in Smouha Alexandria",
        PriceEgp = 3500m,
        Condition = ListingConditions.UsedGood,
        Status = status,
        ExpiresAt = expiresAt,
        AttributesJson = "{}",
    };

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"admin-reports-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class TestCurrentUser(Guid id) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => "admin@jadded.eg";
        public string Role => UserRoles.Admin;
        public Guid? SessionId => null;
    }

    private sealed class SpyNotifier : IListingNotificationDispatcher
    {
        public Task NotifyListingTakenDownAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRestoredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingsRestoredAfterUnbanAsync(Guid sellerId, int restoredCount, int expiredCount, CancellationToken cancellationToken) => Task.CompletedTask;
        public List<Guid> Rejected { get; } = [];
        public Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken) => Task.CompletedTask;

        public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken)
        {
            Rejected.Add(listingId);
            return Task.CompletedTask;
        }
        public Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
