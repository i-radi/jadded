using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminListings;
using Jadded.Application.Features.AdminModeration;
using Jadded.Application.Features.AdminReports;
using Jadded.Application.Features.AdminUsers;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Discovery;
using Jadded.Tests.Unit.Subscriptions;

namespace Jadded.Tests.Unit.AdminUsers;

public sealed class AdminLimitTakedownTests
{
    private static readonly DiscoveryTestUser Admin = new(Guid.NewGuid());

    private static EffectivePlanResolver Resolver(DiscoveryWorld world, FakeAppSettingsStore? settings = null) =>
        SubscriptionTestKit.Resolver(world.Db, settings ?? new FakeAppSettingsStore(), world.Clock);

    private static Listing Add(DiscoveryWorld world, string status, double? expiresInDays = 20, double approvedDaysAgo = 1)
    {
        var listing = world.AddListing(world.Individual, world.Smouha, "Fridge");
        listing.Status = status;
        listing.ExpiresAt = expiresInDays is { } days ? world.Now.AddDays(days) : null;
        listing.ApprovedAt = world.Now.AddDays(-approvedDaysAgo);
        return listing;
    }

    private static Listing AddBanned(DiscoveryWorld world, string? before, double? expiresInDays = 20, double? approvedDaysAgo = 1)
    {
        var listing = Add(world, ListingStatuses.Rejected, expiresInDays);
        listing.ApprovedAt = approvedDaysAgo is { } ago ? world.Now.AddDays(-ago) : null;
        listing.RejectionSource = ListingRejectionSources.Ban;
        listing.ModerationNote = "Account banned";
        listing.StatusBeforeBan = before;
        return listing;
    }

    private static void Report(DiscoveryWorld world, Listing listing) =>
        world.Db.ListingReports.Add(new ListingReport
        {
            Id = Guid.NewGuid(),
            ListingId = listing.Id,
            ReporterId = world.Buyer.Id,
            Reason = ListingReportReasons.Scam,
        });

    private static Task<Application.Common.Bases.Response<AdminUserSummaryDto>> SetLimit(
        DiscoveryWorld world, Guid userId, int limit, double untilDays = 30) =>
        new SetListingLimitOverrideHandler(world.Db, Admin, Resolver(world), world.Clock).Handle(
            new SetListingLimitOverrideRequest(userId, limit, world.Clock.GetUtcNow().AddDays(untilDays), "Trusted seller"),
            CancellationToken.None);

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Override_WinsOverAccountTypeAndPlan_CanBeLower_AndExpiresWithoutAJob(bool paidPlans)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var settings = new FakeAppSettingsStore().With("Features.PaidPlansEnabled", paidPlans);
        if (paidPlans)
        {
            settings = SubscriptionTestKit.PaidSettings();
        }

        // ProSeller holds an unlimited plan while paid plans are on.
        var before = (await Resolver(world, settings).ResolveAsync(world.ProSeller.Id, CancellationToken.None)).MaxActiveListings;
        Assert.True((await SetLimit(world, world.ProSeller.Id, 1, untilDays: 10)).Succeeded);

        var during = await Resolver(world, settings).ResolveAsync(world.ProSeller.Id, CancellationToken.None);
        Assert.Equal(1, during.MaxActiveListings);

        world.Clock.Advance(TimeSpan.FromDays(11));
        var after = await Resolver(world, settings).ResolveAsync(world.ProSeller.Id, CancellationToken.None);
        Assert.Equal(before, after.MaxActiveListings);
    }

    [Fact]
    public async Task SetAndClearLimit_Audit_ExposeUsage_AndRefuseAdminBannedOrBadDates()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        Add(world, ListingStatuses.Approved);
        await db.SaveChangesAsync();

        var set = await SetLimit(world, world.Individual.Id, 12);
        Assert.Equal((12, 12, 1), (set.Data!.ListingLimitOverride, set.Data.EffectiveListingLimit, set.Data.UsedListingSlots));

        foreach (var days in new double[] { 0, -1, 366 })
        {
            Assert.Equal(HttpStatusCode.BadRequest, (await SetLimit(world, world.Individual.Id, 5, days)).StatusCode);
        }

        Assert.Equal(ApiErrorCodes.TargetUserBanned, (await SetLimit(world, world.BannedSeller.Id, 5)).ErrorCode);
        world.Buyer.Role = UserRoles.Admin;
        await db.SaveChangesAsync();
        Assert.Equal(ApiErrorCodes.ListingLimitNotAllowed, (await SetLimit(world, world.Buyer.Id, 5)).ErrorCode);

        var cleared = await new ClearListingLimitOverrideHandler(db, Admin, Resolver(world), world.Clock)
            .Handle(new ClearListingLimitOverrideRequest(world.Individual.Id, null), CancellationToken.None);
        Assert.Null(cleared.Data!.ListingLimitOverride);
        Assert.Null(cleared.Data.ListingLimitOverrideUntil);
        Assert.Equal(
            ["USER_LISTING_LIMIT_CLEARED", "USER_LISTING_LIMIT_SET"],
            (await db.AuditLogs.Select(a => a.Action).ToListAsync()).Order().ToArray());
    }

    [Theory]
    [InlineData(ListingStatuses.Approved)]
    [InlineData(ListingStatuses.SuspendedByReports)]
    public async Task Takedown_UpholdsOpenReports_Notifies_AndIsFinal(string status)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = Add(world, status, expiresInDays: -1);
        listing.IsFeatured = true;
        Report(world, listing);
        await db.SaveChangesAsync();
        var email = new RecordingEmailSender();
        var handler = new TakedownListingHandler(db, Admin, Dispatcher(world, email), world.Clock);

        var result = await handler.Handle(new TakedownListingRequest(listing.Id, "Stolen item"), CancellationToken.None);

        Assert.Equal(ListingStatuses.Rejected, result.Data!.Status);
        Assert.Equal(ListingRejectionSources.Takedown, result.Data.RejectionSource);
        Assert.False(result.Data.CanResubmit);
        Assert.False(listing.IsFeatured);
        var report = await db.ListingReports.SingleAsync();
        Assert.Equal((ListingReportStatuses.Upheld, "Stolen item"), (report.Status, report.ResolutionNote));
        Assert.Equal("LISTING_TAKEDOWN", (await db.AuditLogs.SingleAsync()).Action);
        Assert.Contains("Stolen item", Assert.Single(email.Sent).TextBody, StringComparison.Ordinal);

        var again = await handler.Handle(new TakedownListingRequest(listing.Id, "Stolen item"), CancellationToken.None);
        Assert.Equal(ApiErrorCodes.ListingNotTakedownable, again.ErrorCode);
    }

    [Fact]
    public async Task Unban_RestoresStoredStatus_LegacyRows_AndExpiredOnes()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        await SetLimit(world, world.Individual.Id, 50);
        var pending = AddBanned(world, ListingStatuses.PendingReview, null, null);
        var revision = AddBanned(world, ListingStatuses.NeedsRevision, null, null);
        var lapsed = AddBanned(world, ListingStatuses.Approved, -1);
        var suspended = AddBanned(world, ListingStatuses.SuspendedByReports);
        Report(world, suspended);
        var suspendedDismissed = AddBanned(world, ListingStatuses.SuspendedByReports);
        var legacyLive = AddBanned(world, null);
        var legacyLapsed = AddBanned(world, null, -1);
        var legacyNeverApproved = AddBanned(world, null, null, null);
        await db.SaveChangesAsync();
        var notifier = new NoOpUnbanNotifier();

        await Unban(world, notifier);

        Assert.Equal(ListingStatuses.PendingReview, pending.Status);
        Assert.Equal(world.Now, pending.ReviewEnteredAt);
        Assert.Equal(ListingStatuses.NeedsRevision, revision.Status);
        Assert.Equal(ListingStatuses.Expired, lapsed.Status);
        Assert.Equal(ListingStatuses.SuspendedByReports, suspended.Status);
        Assert.Equal(ListingStatuses.Approved, suspendedDismissed.Status);
        Assert.Equal(ListingStatuses.Approved, legacyLive.Status);
        Assert.Null(legacyLive.RejectionSource);
        Assert.Null(legacyLive.ModerationNote);
        Assert.Equal(ListingStatuses.Rejected, legacyLapsed.Status);
        Assert.Equal(ListingRejectionSources.Ban, legacyNeverApproved.RejectionSource);
        Assert.Equal((world.Individual.Id, 5, 1), Assert.Single(notifier.Unbans));
        Assert.Equal("false|restored:5|expired:1", (await db.AuditLogs.SingleAsync(a => a.Action == "USER_UNBANNED")).NewValue);
    }

    [Fact]
    public async Task Unban_NeverExceedsTheLimit_OldestApprovedFirst()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        await SetLimit(world, world.Individual.Id, 2);
        var newest = AddBanned(world, ListingStatuses.Approved, approvedDaysAgo: 1);
        var oldest = AddBanned(world, ListingStatuses.Approved, approvedDaysAgo: 9);
        var middle = AddBanned(world, ListingStatuses.Approved, approvedDaysAgo: 5);
        var suspended = AddBanned(world, ListingStatuses.SuspendedByReports, approvedDaysAgo: 0.5);
        Report(world, suspended);
        var pending = AddBanned(world, ListingStatuses.PendingReview, null, null);
        await db.SaveChangesAsync();

        await Unban(world, new NoOpUnbanNotifier());

        Assert.Equal(ListingStatuses.Approved, oldest.Status);
        Assert.Equal(ListingStatuses.Approved, middle.Status);
        Assert.Equal(ListingStatuses.Expired, newest.Status);
        Assert.Equal(world.Now, suspended.ExpiresAt);

        // A never-reviewed listing must not become renewable (renewal skips moderation).
        Assert.Equal((ListingStatuses.Rejected, ListingRejectionSources.Moderation), (pending.Status, pending.RejectionSource));
        Assert.Equal(2, await db.Listings.CountAsync(ListingLifecycle.OccupiesSlot(world.Individual.Id, world.Now)));
    }

    [Fact]
    public async Task Ban_StoresThePreviousStatus_AndUnbanRestoresIt()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = Add(world, ListingStatuses.Approved);
        await db.SaveChangesAsync();

        await Ban(world);
        Assert.Equal(ListingStatuses.Approved, listing.StatusBeforeBan);

        await Unban(world, new NoOpUnbanNotifier());

        Assert.Equal(ListingStatuses.Approved, listing.Status);
        Assert.Null(listing.StatusBeforeBan);
    }

    [Fact]
    public async Task ModerationQueue_OrdersByWaitingTime_SoAResubmittedListingGoesLast()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var oldButResubmitted = Add(world, ListingStatuses.PendingReview, null);
        oldButResubmitted.CreatedAt = world.Now.AddDays(-30);
        oldButResubmitted.ReviewEnteredAt = world.Now;
        var waiting = Add(world, ListingStatuses.PendingReview, null);
        waiting.CreatedAt = world.Now.AddDays(-2);
        waiting.ReviewEnteredAt = world.Now.AddDays(-2);
        await db.SaveChangesAsync();

        var page = await new ListModerationQueuePagedHandler(db, new FakeAppSettingsStore(), world.Clock)
            .Handle(new ListModerationQueuePagedRequest(1, 10, null, null, null, null), CancellationToken.None);

        Assert.Equal([waiting.Id, oldButResubmitted.Id], page.Data!.Items.Select(x => x.Id).ToArray());
        Assert.Equal(waiting.ReviewEnteredAt, page.Data.Items[0].ReviewEnteredAt);
    }

    [Fact]
    public async Task ReclassifyIndividual_ClearsMerchantState_AndRefusesIndividuals()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var handler = new ReclassifyIndividualHandler(db, Admin, Resolver(world), world.Clock);

        var result = await handler.Handle(new ReclassifyIndividualRequest(world.Merchant.Id, "Chose it by mistake"), CancellationToken.None);

        Assert.Equal(UserAccountTypes.Individual, result.Data!.AccountType);
        Assert.False(result.Data.IsVerifiedMerchant);
        Assert.Null(result.Data.ShowroomName);
        Assert.Equal("USER_RECLASSIFIED_INDIVIDUAL", (await db.AuditLogs.SingleAsync()).Action);
        var again = await handler.Handle(new ReclassifyIndividualRequest(world.Merchant.Id, "Again please"), CancellationToken.None);
        Assert.Equal(ApiErrorCodes.AccountAlreadyIndividual, again.ErrorCode);
    }

    [Fact]
    public async Task AdminListings_ListLiveOnes_SearchableByIdTitleOrSellerEmail()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var live = Add(world, ListingStatuses.Approved);
        var suspended = world.AddListing(world.Merchant, world.Smouha, "Corner sofa");
        suspended.Status = ListingStatuses.SuspendedByReports;
        var soldLongAgo = Add(world, ListingStatuses.Sold);
        soldLongAgo.SoldAt = world.Now.AddDays(-8);
        await db.SaveChangesAsync();

        async Task<Guid[]> Search(string? term) =>
            (await new ListAdminListingsPagedHandler(db, world.Clock)
                .Handle(new ListAdminListingsPagedRequest(1, 10, term, null, null, null), CancellationToken.None))
            .Data!.Items.Select(x => x.Id).Order().ToArray();

        Assert.Equal(new[] { live.Id, suspended.Id, soldLongAgo.Id }.Order().ToArray(), await Search(null));
        Assert.Equal([suspended.Id], await Search("SOFA"));
        Assert.Equal([live.Id], await Search(live.Id.ToString()));
        Assert.Equal([suspended.Id], await Search(world.Merchant.Email.ToUpperInvariant()));
    }

    [Fact]
    public async Task AdminListings_PutLiveOnesFirst_AndFilterByEffectiveStatus()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var live = Add(world, ListingStatuses.Approved);
        live.CreatedAt = world.Now.AddDays(-9);
        var lapsed = Add(world, ListingStatuses.Approved, expiresInDays: -1);
        var sold = Add(world, ListingStatuses.Sold);
        sold.SoldAt = world.Now.AddDays(-1);
        sold.CreatedAt = world.Now.AddDays(-2);
        await db.SaveChangesAsync();

        async Task<AdminListingSummaryDto[]> List(string? status) =>
            (await new ListAdminListingsPagedHandler(db, world.Clock)
                .Handle(new ListAdminListingsPagedRequest(1, 10, null, null, null, null, status), CancellationToken.None))
            .Data!.Items.ToArray();

        Assert.Equal([live.Id, lapsed.Id, sold.Id], (await List(null)).Select(x => x.Id).ToArray());
        var expired = Assert.Single(await List(ListingStatuses.Expired));
        Assert.Equal((lapsed.Id, ListingStatuses.Expired), (expired.Id, expired.Status));
        Assert.Equal(sold.Id, Assert.Single(await List(ListingStatuses.Sold)).Id);
    }

    [Theory]
    [InlineData(ListingStatuses.Expired, null, true)]
    [InlineData(ListingStatuses.Sold, 6, true)]
    [InlineData(ListingStatuses.Sold, 8, false)]
    [InlineData(ListingStatuses.PendingReview, null, false)]
    public async Task Takedown_CoversWhatTheSellerCouldStillBringBack(string status, int? soldDaysAgo, bool allowed)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = Add(world, status);
        listing.SoldAt = soldDaysAgo is { } days ? world.Now.AddDays(-days) : null;
        await db.SaveChangesAsync();

        var result = await new TakedownListingHandler(db, Admin, new NoOpUnbanNotifier(), world.Clock)
            .Handle(new TakedownListingRequest(listing.Id, "Stolen item"), CancellationToken.None);

        Assert.Equal(allowed, result.Succeeded);
        Assert.Equal(allowed ? ListingStatuses.Rejected : status, listing.Status);
        if (allowed)
        {
            Assert.False(ListingLifecycle.CanRenew(listing.Status, listing.ExpiresAt, world.Now));
            Assert.False(ListingLifecycle.CanReactivate(listing.Status, listing.SoldAt, world.Now));
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task BanOrAdminPromotion_ClearsTheLimitOverride(bool promote)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        await SetLimit(world, world.Individual.Id, 20);

        if (promote)
        {
            await new UpdateUserRoleHandler(db, Admin, new NoOpTokenState(), Resolver(world), world.Clock)
                .Handle(new UpdateUserRoleRequest(world.Individual.Id, UserRoles.Admin, "Ops team"), CancellationToken.None);
        }
        else
        {
            await Ban(world);
        }

        Assert.Null(world.Individual.ListingLimitOverride);
        Assert.Null(world.Individual.ListingLimitOverrideUntil);
        Assert.Single(await db.AuditLogs.Where(a => a.Action == "USER_LISTING_LIMIT_CLEARED").ToListAsync());
    }

    [Fact]
    public async Task Unban_BringsBackTheRevisionNote()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var revision = Add(world, ListingStatuses.NeedsRevision, null);
        revision.ModerationNote = "Add clearer photos";
        var live = Add(world, ListingStatuses.Approved);
        live.ModerationNote = "Looks good";
        await db.SaveChangesAsync();

        await Ban(world);
        Assert.Equal("Account banned", revision.ModerationNote);
        await Unban(world, new NoOpUnbanNotifier());

        Assert.Equal((ListingStatuses.NeedsRevision, "Add clearer photos"), (revision.Status, revision.ModerationNote));
        Assert.Null(revision.NoteBeforeBan);
        Assert.Null(live.ModerationNote);
    }

    [Fact]
    public async Task DismissingReports_TellsTheSellerTheListingIsLiveAgain()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.Individual.PreferredLanguage = UserLanguages.English;
        var listing = Add(world, ListingStatuses.SuspendedByReports);
        Report(world, listing);
        await db.SaveChangesAsync();
        var email = new RecordingEmailSender();

        await new DismissListingReportsHandler(db, Admin, Dispatcher(world, email), world.Clock)
            .Handle(new DismissListingReportsRequest(listing.Id, null), CancellationToken.None);

        Assert.Equal("Your listing is live again", Assert.Single(email.Sent).Subject);
    }

    [Fact]
    public async Task UnbanMessage_IsOnePerAccount_WithoutAListingId()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        db.DevicePushTokens.Add(new DevicePushToken { Id = Guid.NewGuid(), UserId = world.Individual.Id, Token = "ExponentPushToken[a]", Platform = PushPlatforms.Android });
        await db.SaveChangesAsync();
        var email = new RecordingEmailSender();
        var push = new FakePushSender();

        await Dispatcher(world, email, push).NotifyListingsRestoredAfterUnbanAsync(world.Individual.Id, 3, 1, CancellationToken.None);

        Assert.Contains("3", Assert.Single(email.Sent).TextBody, StringComparison.Ordinal);
        Assert.Equal(
            new Dictionary<string, string> { ["type"] = "listing", ["event"] = "restored" },
            Assert.Single(push.Sent).Data);
    }

    [Theory]
    [InlineData(true, true, false)]
    [InlineData(false, false, false)]
    [InlineData(false, true, true)]
    public async Task SubscriptionMessages_SkipBannedInactiveAndDeletedUsers(bool banned, bool active, bool deleted)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.Individual.IsBanned = banned;
        world.Individual.IsActive = active;
        world.Individual.IsDeleted = deleted;
        db.DevicePushTokens.Add(new DevicePushToken { Id = Guid.NewGuid(), UserId = world.Individual.Id, Token = "ExponentPushToken[a]", Platform = PushPlatforms.Android });
        await db.SaveChangesAsync();
        var email = new RecordingEmailSender();
        var push = new FakePushSender();

        await new SubscriptionNotificationDispatcher(db, email, push, NullLogger<SubscriptionNotificationDispatcher>.Instance)
            .NotifyExpiredAsync(world.Individual.Id, Guid.NewGuid(), "x", "Full Move", CancellationToken.None);

        Assert.Empty(email.Sent);
        Assert.Empty(push.Sent);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ExpiryJob_DoesNotOverwriteAListingRenewedBetweenLoadAndSave(bool reminder)
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        var name = $"expiry-race-{Guid.NewGuid():N}";
        DbContextOptionsBuilder<ApplicationDBContext> Options() =>
            new DbContextOptionsBuilder<ApplicationDBContext>().UseInMemoryDatabase(name);
        await using var db = new ApplicationDBContext(Options().Options);
        var listing = new Listing
        {
            Id = Guid.NewGuid(),
            Title = "Fridge",
            Status = ListingStatuses.Approved,
            ExpiresAt = now.AddDays(reminder ? 1 : -1),
        };
        db.Listings.Add(listing);
        await db.SaveChangesAsync();
        var renewedUntil = now.AddDays(30);
        var interceptor = new RenewBeforeSave(name, listing.Id, renewedUntil);
        await using var jobDb = new ApplicationDBContext(Options().AddInterceptors(interceptor).Options);
        var notifier = new NoOpUnbanNotifier();

        var processed = reminder
            ? await ListingExpirationProcessor.SendExpiryRemindersAsync(jobDb, notifier, clock, NullLogger.Instance, CancellationToken.None)
            : await ListingExpirationProcessor.ExpireDueListingsAsync(jobDb, notifier, clock, NullLogger.Instance, CancellationToken.None);

        Assert.True(interceptor.Ran);
        Assert.Equal(0, processed);
        var stored = await db.Listings.AsNoTracking().SingleAsync(x => x.Id == listing.Id);
        Assert.Equal((ListingStatuses.Approved, renewedUntil), (stored.Status, stored.ExpiresAt!.Value));
        Assert.Null(stored.ExpiryReminderSentAt);
    }

    private static Task<Application.Common.Bases.Response<AdminUserSummaryDto>> Ban(DiscoveryWorld world) =>
        new BanUserHandler(world.Db, Admin, new NoOpTokenState(), new RecordingEmailSender(), Resolver(world), world.Clock,
                NullLogger<BanUserHandler>.Instance)
            .Handle(new BanUserRequest(world.Individual.Id, "Scam listings"), CancellationToken.None);

    private static ListingNotificationDispatcher Dispatcher(DiscoveryWorld world, RecordingEmailSender email, FakePushSender? push = null) =>
        new(
            world.Db,
            email,
            push ?? new FakePushSender(),
            new Application.Common.PostCommitActions(NullLogger<Application.Common.PostCommitActions>.Instance),
            Options.Create(new PublicWebOptions { BaseUrl = "https://web.example/" }),
            NullLogger<ListingNotificationDispatcher>.Instance);

    private static Task<Application.Common.Bases.Response<AdminUserSummaryDto>> Unban(DiscoveryWorld world, NoOpUnbanNotifier notifier)
    {
        var resolver = Resolver(world);
        return new UnbanUserHandler(world.Db, Admin, new NoOpTokenState(), new DefaultSellerQuotaProvider(resolver), notifier, resolver, world.Clock)
            .Handle(new UnbanUserRequest(world.Individual.Id, null), CancellationToken.None);
    }

    private sealed class NoOpTokenState : Application.Common.Interfaces.IAccessTokenStateCheck
    {
        public Task<Application.Common.Interfaces.AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public void InvalidateUser(Guid userId)
        {
        }
    }

    private sealed class RenewBeforeSave(string database, Guid listingId, DateTime expiresAt) : SaveChangesInterceptor
    {
        public bool Ran { get; private set; }

        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (!Ran)
            {
                Ran = true;
                await using var other = new ApplicationDBContext(new DbContextOptionsBuilder<ApplicationDBContext>()
                    .UseInMemoryDatabase(database)
                    .Options);
                var listing = await other.Listings.SingleAsync(x => x.Id == listingId, cancellationToken);
                listing.ExpiresAt = expiresAt;
                await other.SaveChangesAsync(cancellationToken);
            }

            return result;
        }
    }
}
