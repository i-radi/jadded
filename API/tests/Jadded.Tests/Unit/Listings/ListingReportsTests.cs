using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;
using Jadded.Domain.Settings;
using Jadded.Domain.Users;
using Jadded.Domain.Listings;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Listings;

public sealed class ListingReportsTests
{
    [Fact]
    public void Migration0008_Exists_DefinesUniqueReporterIndex_6Reasons_AndThresholdSeed()
    {
        var path = FindRepoFile("db", "migrations", "0008_listing_reports.sql");
        Assert.True(File.Exists(path), $"Expected migration at {path}");

        var sql = File.ReadAllText(path);
        Assert.Contains("ux_listing_reports_listing_reporter", sql);
        Assert.Contains("Moderation.AutoHideReportThreshold", sql);

        foreach (var reason in ListingReportReasons.All)
        {
            Assert.Contains($"'{reason}'", sql);
        }
    }

    [Fact]
    public async Task CreateListingReportHandler_GuardsSelfNonApprovedMissingAndDuplicateReports()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var sellerId = Guid.NewGuid();
        var buyerId = Guid.NewGuid();
        var approved = MakeListing(sellerId, ListingStatuses.Approved);
        var pending = MakeListing(sellerId, ListingStatuses.PendingReview);
        db.Listings.AddRange(approved, pending);
        await db.SaveChangesAsync();

        var notifier = new SpyNotifier();

        // Missing listing -> 404 LISTING_NOT_FOUND
        var missingRes = await new CreateListingReportHandler(db, new TestCurrentUser(buyerId), notifier, clock, NullLogger<CreateListingReportHandler>.Instance)
            .Handle(new CreateListingReportRequest(Guid.NewGuid(), ListingReportReasons.Scam, null), CancellationToken.None);
        Assert.Equal(HttpStatusCode.NotFound, missingRes.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingNotFound, missingRes.ErrorCode);

        // Self-report -> 403 CANNOT_REPORT_OWN_LISTING
        var selfRes = await new CreateListingReportHandler(db, new TestCurrentUser(sellerId), notifier, clock, NullLogger<CreateListingReportHandler>.Instance)
            .Handle(new CreateListingReportRequest(approved.Id, ListingReportReasons.FakePrice, null), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Forbidden, selfRes.StatusCode);
        Assert.Equal(ApiErrorCodes.CannotReportOwnListing, selfRes.ErrorCode);

        // Non-Approved -> 409 LISTING_NOT_REPORTABLE
        var pendingRes = await new CreateListingReportHandler(db, new TestCurrentUser(buyerId), notifier, clock, NullLogger<CreateListingReportHandler>.Instance)
            .Handle(new CreateListingReportRequest(pending.Id, ListingReportReasons.FakePrice, null), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Conflict, pendingRes.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingNotReportable, pendingRes.ErrorCode);

        // First report succeeds, duplicate from same user -> 409 DUPLICATE_REPORT
        var buyerHandler = new CreateListingReportHandler(db, new TestCurrentUser(buyerId), notifier, clock, NullLogger<CreateListingReportHandler>.Instance);
        var first = await buyerHandler.Handle(new CreateListingReportRequest(approved.Id, ListingReportReasons.FakePrice, "Wrong price"), CancellationToken.None);
        Assert.True(first.Succeeded);
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);

        var dup = await buyerHandler.Handle(new CreateListingReportRequest(approved.Id, ListingReportReasons.Scam, null), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Conflict, dup.StatusCode);
        Assert.Equal(ApiErrorCodes.DuplicateReport, dup.ErrorCode);
    }

    [Fact]
    public async Task CreateListingReportHandler_AutoHidesAtDefaultThreshold3_AndRespectsCustomThreshold()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var sellerId = Guid.NewGuid();
        var reporter1 = await AddUserAsync(db);
        var reporter2 = await AddUserAsync(db);
        var reporter3 = await AddUserAsync(db);
        var reporter4 = await AddUserAsync(db);
        var reporter5 = await AddUserAsync(db);
        var listing = MakeListing(sellerId, ListingStatuses.Approved);
        listing.IsFeatured = true;
        db.Listings.Add(listing);
        await db.SaveChangesAsync();

        var notifier = new SpyNotifier();

        // Reports 1 and 2 keep listing Approved
        var r1 = await new CreateListingReportHandler(db, new TestCurrentUser(reporter1), notifier, clock, NullLogger<CreateListingReportHandler>.Instance)
            .Handle(new CreateListingReportRequest(listing.Id, ListingReportReasons.FakePrice, null), CancellationToken.None);
        Assert.False(r1.Data!.AutoHidden);
        Assert.Equal(1, r1.Data.OpenReportsCount);

        var r2 = await new CreateListingReportHandler(db, new TestCurrentUser(reporter2), notifier, clock, NullLogger<CreateListingReportHandler>.Instance)
            .Handle(new CreateListingReportRequest(listing.Id, ListingReportReasons.Scam, null), CancellationToken.None);
        Assert.False(r2.Data!.AutoHidden);
        Assert.Equal(2, r2.Data.OpenReportsCount);
        Assert.Equal(ListingStatuses.Approved, (await db.Listings.SingleAsync(x => x.Id == listing.Id)).Status);

        // 3rd report triggers auto-hide
        var r3 = await new CreateListingReportHandler(db, new TestCurrentUser(reporter3), notifier, clock, NullLogger<CreateListingReportHandler>.Instance)
            .Handle(new CreateListingReportRequest(listing.Id, ListingReportReasons.Inappropriate, null), CancellationToken.None);
        Assert.True(r3.Data!.AutoHidden);
        Assert.Equal(3, r3.Data.OpenReportsCount);

        var hiddenListing = await db.Listings.SingleAsync(x => x.Id == listing.Id);
        Assert.Equal(ListingStatuses.SuspendedByReports, hiddenListing.Status);
        Assert.False(hiddenListing.IsFeatured);
        Assert.Contains("LISTING_AUTO_HIDDEN", await db.AuditLogs.Select(x => x.Action).ToListAsync());
        Assert.Single(notifier.Suspended);

        // Custom threshold {"value":2} triggers auto-hide on 2nd report
        var listing2 = MakeListing(sellerId, ListingStatuses.Approved);
        db.Listings.Add(listing2);
        db.AppSettings.Add(new AppSettingRecord
        {
            Key = CreateListingReportHandler.AutoHideThresholdSettingKey,
            ValueJson = "{\"value\":2}",
            UpdatedAt = clock.GetUtcNow().UtcDateTime,
        });
        await db.SaveChangesAsync();

        await new CreateListingReportHandler(db, new TestCurrentUser(reporter4), notifier, clock, NullLogger<CreateListingReportHandler>.Instance)
            .Handle(new CreateListingReportRequest(listing2.Id, ListingReportReasons.AlreadySold, null), CancellationToken.None);
        var custom2 = await new CreateListingReportHandler(db, new TestCurrentUser(reporter5), notifier, clock, NullLogger<CreateListingReportHandler>.Instance)
            .Handle(new CreateListingReportRequest(listing2.Id, ListingReportReasons.DisguisedMerchant, null), CancellationToken.None);
        Assert.True(custom2.Data!.AutoHidden);
        Assert.Equal(ListingStatuses.SuspendedByReports, (await db.Listings.SingleAsync(x => x.Id == listing2.Id)).Status);
    }

    private static async Task<Guid> AddUserAsync(ApplicationDBContext db)
    {
        var id = Guid.NewGuid();
        db.Users.Add(new User { Id = id, FullName = "Reporter", Email = $"{id:N}@jadded.eg", Role = UserRoles.User, IsActive = true, IsEmailVerified = true });
        await db.SaveChangesAsync();
        return id;
    }

    private static Listing MakeListing(Guid sellerId, string status) => new()
    {
        Id = Guid.NewGuid(),
        SellerId = sellerId,
        CategoryId = Guid.NewGuid(),
        GovernorateId = Guid.NewGuid(),
        DistrictId = Guid.NewGuid(),
        Title = "Reported Fridge",
        Description = "Clean appliance listing in Alexandria",
        PriceEgp = 3500m,
        Condition = ListingConditions.UsedGood,
        Status = status,
        AttributesJson = "{}",
    };

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"listing-reports-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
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

    private sealed class TestCurrentUser(Guid id) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => "buyer@jadded.eg";
        public Guid? SessionId => null;
    }

    private sealed class SpyNotifier : IListingNotificationDispatcher
    {
        public Task NotifyListingTakenDownAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRestoredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingsRestoredAfterUnbanAsync(Guid sellerId, int restoredCount, int expiredCount, CancellationToken cancellationToken) => Task.CompletedTask;
        public List<Guid> Suspended { get; } = [];
        public Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken) => Task.CompletedTask;

        public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken)
        {
            Suspended.Add(listingId);
            return Task.CompletedTask;
        }
    }
}
