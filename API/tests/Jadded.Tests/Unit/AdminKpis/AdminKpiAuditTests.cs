using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminAlerts;
using Jadded.Application.Features.AdminAudit;
using Jadded.Application.Features.AdminDashboard;
using Jadded.Application.Features.AdminListings;
using Jadded.Application.Features.AdminUsers;
using Jadded.Application.Features.Listings;
using Jadded.Application.Notifications;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;
using Jadded.Domain.Users;
using Jadded.Persistence;
using Jadded.Tests.Unit.Discovery;
using Jadded.Tests.Unit.Security;
using Jadded.Tests.Unit.Subscriptions;
using static Jadded.Tests.Unit.Auth.AuthEndToEndHttpTests;

namespace Jadded.Tests.Unit.AdminKpis;

public sealed class AdminKpiAuditTests
{
    private static readonly Guid AdminId = Guid.NewGuid();

    private static DateTime Utc(int month, int day, int hour = 0, int minute = 0) =>
        new(2026, month, day, hour, minute, 0, DateTimeKind.Utc);

    [Theory]
    // Winter is UTC+2.
    [InlineData(1, 15, 1, 14, 22)]
    // Clocks jump from 00:00 to 01:00 on the last Friday of April: the day starts at 01:00 (+3).
    [InlineData(4, 24, 4, 23, 22)]
    [InlineData(4, 25, 4, 24, 21)]
    // Clocks fall back at the end of the last Thursday of October.
    [InlineData(10, 29, 10, 28, 21)]
    [InlineData(10, 30, 10, 29, 22)]
    public void CairoDays_StartAtTheRightInstant_AcrossClockChanges(int month, int day, int utcMonth, int utcDay, int utcHour)
    {
        var start = CairoCalendar.StartOfDayUtc(new DateOnly(2026, month, day));

        Assert.Equal(Utc(utcMonth, utcDay, utcHour), start);
        Assert.Equal(new DateOnly(2026, month, day), CairoCalendar.Date(start));
        Assert.Equal(new DateOnly(2026, month, day).AddDays(-1), CairoCalendar.Date(start.AddSeconds(-1)));
    }

    [Fact]
    public async Task Dashboard_CountsByCairoDay_AndMeasuresTheShiftedCohort()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        // 15 June 2026 12:00 UTC; the Cairo day began 14 June 21:00 UTC.
        var today = Utc(6, 14, 21);
        AddUser(db, today, "tiktok");
        AddUser(db, today.AddSeconds(-1), null);
        AddUser(db, today.AddDays(-6), " ");
        AddUser(db, today.AddDays(-6).AddSeconds(-1), "facebook");
        AddUser(db, today, "tiktok", verified: false);
        AddUser(db, today, "tiktok", role: UserRoles.Admin);

        var contacted = Published(world, world.Now.AddDays(-8));
        var lateContact = Published(world, world.Now.AddDays(-10));
        lateContact.Status = ListingStatuses.Sold;
        var tooYoung = Published(world, world.Now.AddDays(-2));
        var beforeTracking = Published(world, world.Now.AddDays(-13));
        Reveal(db, contacted.Id, contacted.FirstPublishedAt!.Value.AddDays(7), world.Buyer.Id);
        Reveal(db, lateContact.Id, lateContact.FirstPublishedAt!.Value.AddDays(7).AddMinutes(1), world.Buyer.Id);
        Reveal(db, tooYoung.Id, today, world.Buyer.Id);
        Reveal(db, tooYoung.Id, today.AddMinutes(1), world.Buyer.Id);
        Reveal(db, beforeTracking.Id, today.AddSeconds(-1), world.Buyer.Id);
        db.GeoWaitlist.Add(new GeoWaitlistEntry { Id = Guid.NewGuid(), Email = "a@b.c", CreatedAt = today, IsDeleted = true });
        await db.SaveChangesAsync();

        var settings = new FakeAppSettingsStore().With(GetAdminDashboardHandler.TrackingStartedKey, world.Now.AddDays(-12).ToString("O"));
        var dashboard = (await new GetAdminDashboardHandler(db, settings, world.Clock)
            .Handle(new GetAdminDashboardRequest(), CancellationToken.None)).Data!;

        Assert.Equal((1, 2, 1), (dashboard.Periods.Today.NewUsers, dashboard.Periods.Today.ContactReveals, dashboard.Periods.Today.Waitlist));
        Assert.Equal(1, dashboard.Periods.Today.UniqueContacts);
        Assert.Equal(today, dashboard.Periods.Today.From);
        Assert.Equal(3, dashboard.Periods.Last7.NewUsers);
        Assert.Equal([new UtmCountDto("direct", 2), new UtmCountDto("tiktok", 1)], dashboard.Periods.Last7.Utm);
        // Listings published 7 to 14 days ago and after tracking began.
        Assert.Equal(new ContactedCohortDto(2, 1, 0.5), dashboard.Periods.Last7.ContactedWithin7d);
        Assert.Null(dashboard.Periods.Today.ContactedWithin7d.Share);
        Assert.Equal((0, 0), (dashboard.Snapshot.ActiveMerchant, dashboard.Snapshot.AwaitingReview));
        Assert.Equal("Africa/Cairo", dashboard.TimeZone);
    }

    [Fact]
    public void UtmSources_KeepTheTopTen_AndStillAddUp()
    {
        var rows = Enumerable.Range(1, 13).Select(i => ((string?)$"s{i:00}", i)).Append((null, 100)).Append(("other", 50)).ToList();

        var result = GetAdminDashboardHandler.TopUtmSources(rows);

        Assert.Equal(10, result.Count);
        Assert.Equal(rows.Sum(r => r.Item2), result.Sum(r => r.Count));
        Assert.Equal("direct", result[0].Source);
        Assert.Single(result, r => r.Source == "other");
    }

    [Fact]
    public async Task Reveal_IsRecordedForBuyersOnly()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = world.AddListing(world.Merchant, world.Smouha, "Sofa");
        await db.SaveChangesAsync();

        foreach (var user in new[] { new TestUser(world.Buyer.Id), new TestUser(world.Merchant.Id), new TestUser(AdminId, role: UserRoles.Admin) })
        {
            var result = await new RevealListingContactHandler(
                    db, user, new EfPersistenceOperations(db), Options.Create(new PublicWebOptions()), world.Clock)
                .Handle(new RevealListingContactRequest(listing.Id, "whatsapp"), CancellationToken.None);
            Assert.True(result.Succeeded);
        }

        var row = await db.ListingContactReveals.SingleAsync();
        Assert.Equal((listing.Id, world.Buyer.Id, "whatsapp"), (row.ListingId, row.UserId!.Value, row.Channel.ToLowerInvariant()));
    }

    [Fact]
    public void Csv_QuotesEverything_AndNeutralisesFormulas()
    {
        CsvColumn<object?>[] columns = [new("Value", "القيمة", x => x)];
        object?[] values =
        [
            "=1+1", "+x", "-x", "@x", "\tx", "\uFF1Dx", "say \"hi\", ok", "غرفة نوم",
            -5m, true, null, new CsvPhone("+201012345678"), Utc(6, 14, 21, 5),
        ];

        var bytes = CsvWriter.Write(values, columns, arabic: false);
        var text = Encoding.UTF8.GetString(bytes, 3, bytes.Length - 3);

        Assert.Equal([0xEF, 0xBB, 0xBF], bytes[..3]);
        Assert.Equal(
            string.Join("\r\n", "\"Value\"", "\"'=1+1\"", "\"'+x\"", "\"'-x\"", "\"'@x\"", "\"'\tx\"", "\"'\uFF1Dx\"",
                "\"say \"\"hi\"\", ok\"", "\"غرفة نوم\"", "\"-5\"", "\"Yes\"", "\"\"", "\"20 10 1234 5678\"", "\"2026-06-15 00:05\"", string.Empty),
            text);
    }

    [Fact]
    public async Task Export_UsesTheListFilter_AndIsAuditedOrRefused()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var exporter = new CsvExporter(db, new TestUser(AdminId), new FakeHeaders("ar-EG"), world.Clock);
        var handler = new ExportAdminUsersHandler(db, exporter);

        var result = await handler.Handle(
            new ExportAdminUsersRequest(new ListAdminUsersPagedRequest(1, 1, "Merchant", null, null, null)), CancellationToken.None);

        var lines = Encoding.UTF8.GetString(result.Data!.Content).TrimEnd().Split("\r\n");
        Assert.Equal(2, lines.Length);
        Assert.Contains("الاسم", lines[0], StringComparison.Ordinal);
        Assert.Contains("Merchant Seller", lines[1], StringComparison.Ordinal);
        Assert.DoesNotContain("hash", lines[1], StringComparison.Ordinal);
        Assert.Equal("jadded-users-20260615-1500.csv", result.Data.FileName);
        var audit = await db.AuditLogs.SingleAsync();
        Assert.Equal(("CSV_EXPORTED", "export:users"), (audit.Action, audit.Target));
        Assert.Contains("\"rows\":1", audit.Details, StringComparison.Ordinal);

        for (var i = 0; i < CsvExporter.MaxRows; i++)
        {
            AddUser(db, world.Now, null);
        }

        await db.SaveChangesAsync();
        var tooLarge = await handler.Handle(
            new ExportAdminUsersRequest(new ListAdminUsersPagedRequest(1, 1, null, null, null, null)), CancellationToken.None);

        Assert.Equal(ApiErrorCodes.ExportTooLarge, tooLarge.ErrorCode);
        Assert.Equal(1, await db.AuditLogs.CountAsync());
    }

    [Fact]
    public async Task Digest_MailsEachAdminCountsOnly_OncePerInterval()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        AddUser(db, world.Now, null, role: UserRoles.Admin);
        var second = AddUser(db, world.Now, null, role: UserRoles.Admin);
        second.PreferredLanguage = UserLanguages.English;
        var settings = new FakeAppSettingsStore();
        var mail = new FailingSender();
        var digest = new PendingWorkDigestProcessor(
            db, settings, mail, Options.Create(new PublicWebOptions { BaseUrl = "https://x.example/" }), world.Clock,
            NullLogger<PendingWorkDigestProcessor>.Instance);

        Task<int> Run() => digest.RunAsync(CancellationToken.None);

        var waiting = world.AddListing(world.Merchant, world.Smouha, "Secret title");
        waiting.Status = ListingStatuses.PendingReview;
        waiting.ReviewEnteredAt = world.Now.AddHours(-11);
        await db.SaveChangesAsync();
        Assert.Equal(0, await Run()); // under the 12 hour threshold

        waiting.ReviewEnteredAt = world.Now.AddHours(-13);
        await db.SaveChangesAsync();
        mail.Fail = true;
        Assert.Equal(0, await Run());
        Assert.Null(await settings.GetRawAsync(AlertSettings.LastDigestSentAtKey)); // retried next run

        mail.Fail = false;
        Assert.Equal(2, await Run());
        var english = mail.Sent.Single(m => m.To == second.Email);
        Assert.Contains("Listings awaiting review: 1 (oldest 13 h) https://x.example/admin/moderation", english.TextBody, StringComparison.Ordinal);
        Assert.DoesNotContain("Secret title", english.TextBody, StringComparison.Ordinal);

        world.Clock.Advance(TimeSpan.FromHours(5));
        Assert.Equal(0, await Run());
        world.Clock.Advance(TimeSpan.FromHours(1));
        Assert.Equal(2, await Run());

        world.Clock.Advance(TimeSpan.FromHours(6));
        settings.With(AlertSettings.DigestEnabledKey, false);
        Assert.Equal(0, await Run());
    }

    [Fact]
    public async Task Audit_FiltersByActorActionEntityAndCairoDates()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listingId = Guid.NewGuid();
        Log(db, world.Buyer.Id, "LISTING_APPROVED", $"listing:{listingId}", Utc(6, 14, 21));
        Log(db, Guid.Empty, "LISTING_EXPIRED", $"listing:{Guid.NewGuid()}", Utc(6, 14, 20, 59));
        Log(db, world.Merchant.Id, "USER_BANNED", $"user:{world.Buyer.Id}", Utc(6, 10));
        world.Merchant.IsDeleted = true;
        await db.SaveChangesAsync();

        async Task<IReadOnlyList<AdminAuditEntryDto>> Search(
            string? actor = null, string? action = null, string? type = null, string? id = null, string? from = null, string? to = null) =>
            (await new ListAdminAuditPagedHandler(db).Handle(
                new ListAdminAuditPagedRequest(1, 10, new AuditFilter(actor, action, type, id, from, to, null)), CancellationToken.None)).Data!.Items;

        Assert.Equal(3, (await Search()).Count);
        Assert.Equal(listingId.ToString(), Assert.Single(await Search(actor: "BUYER")).EntityId);
        Assert.Equal("LISTING_EXPIRED", Assert.Single(await Search(actor: "system")).Action);
        Assert.Equal(2, (await Search(action: "USER_BANNED,LISTING_APPROVED")).Count);
        Assert.Equal(2, (await Search(type: "listing")).Count);
        Assert.Single(await Search(type: "listing", id: listingId.ToString()));
        Assert.Equal("LISTING_APPROVED", Assert.Single(await Search(from: "2026-06-15", to: "2026-06-15")).Action);
        var deletedActor = Assert.Single(await Search(actor: world.Merchant.Id.ToString()));
        Assert.Null(deletedActor.ActorName);
        Assert.Null(deletedActor.ActorEmail);
    }

    [Fact]
    public async Task AdminListings_CoverDeletedOnesAndPhoneSearch_WithAReadOnlyDetail()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var live = world.AddListing(world.Merchant, world.Smouha, "Sofa");
        var gone = world.AddListing(world.Individual, world.Smouha, "Old fridge");
        gone.IsDeleted = true;
        gone.DeletedAt = world.Now;
        db.ListingReports.Add(new ListingReport { Id = Guid.NewGuid(), ListingId = gone.Id, ReporterId = world.Buyer.Id });
        Log(db, AdminId, "LISTING_TAKEN_DOWN", $"listing:{gone.Id}", world.Now);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        async Task<Guid[]> List(string? search, string? status) =>
            (await new ListAdminListingsPagedHandler(db, world.Clock).Handle(
                new ListAdminListingsPagedRequest(1, 10, search, null, null, null, status), CancellationToken.None))
            .Data!.Items.Select(x => x.Id).ToArray();

        Assert.Equal([live.Id], await List(null, null));
        Assert.Equal([gone.Id], await List(null, "Deleted"));
        Assert.Equal([live.Id], await List("010 2222 2222", null));

        var detail = (await new GetAdminListingHandler(db, world.Clock)
            .Handle(new GetAdminListingRequest(gone.Id), CancellationToken.None)).Data!;

        Assert.True(detail.IsDeleted);
        Assert.Equal(ListingStatuses.Approved, detail.Status);
        Assert.Equal(world.Individual.Email, detail.SellerEmail);
        Assert.Equal(world.Buyer.FullName, Assert.Single(detail.Reports).ReporterName);
        Assert.Equal("LISTING_TAKEN_DOWN", Assert.Single(detail.History).Action);
        Assert.Equal(0, detail.ViewCount);
    }

    [Fact]
    public async Task Http_ServesDashboardAuditAndExports_ToAdminsOnly()
    {
        await using var factory = new InMemoryAuthApiFactory();
        var client = factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login", new { email = "admin@jadded.eg", password = "Admin@123456" });
        var token = (await login.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data").GetProperty("accessToken").GetString();

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/dashboard")).StatusCode);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var dashboard = await client.GetAsync("/api/admin/dashboard");
        Assert.Equal(HttpStatusCode.OK, dashboard.StatusCode);
        Assert.True(dashboard.Headers.CacheControl!.NoStore);
        var data = (await dashboard.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data");
        Assert.True(data.GetProperty("periods").GetProperty("last7").GetProperty("contactedWithin7d").TryGetProperty("cohort", out _));

        using var exportRequest = new HttpRequestMessage(HttpMethod.Get, "/api/admin/users/export?search=admin");
        exportRequest.Headers.Add("Origin", "http://localhost:3000");
        var export = await client.SendAsync(exportRequest);
        // The web app reads the file name from another origin.
        Assert.Contains("Content-Disposition", string.Join(',', export.Headers.GetValues("Access-Control-Expose-Headers")), StringComparison.Ordinal);
        Assert.Equal(HttpStatusCode.OK, export.StatusCode);
        Assert.Equal("text/csv; charset=utf-8", export.Content.Headers.ContentType!.ToString());
        Assert.StartsWith("attachment; filename=\"jadded-users-", export.Content.Headers.ContentDisposition!.ToString(), StringComparison.Ordinal);
        Assert.True(export.Headers.CacheControl!.NoStore);

        // "action" is also an MVC route value name; the filter must come from the query string.
        var audit = await client.GetAsync("/api/admin/audit/paged?action=CSV_EXPORTED");
        var page = (await audit.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data");
        Assert.Equal(1, page.GetProperty("total").GetInt32());
        Assert.Equal("export", page.GetProperty("items")[0].GetProperty("entityType").GetString());
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/admin/audit/paged?from=yesterday")).StatusCode);

        var put = await client.PutAsJsonAsync("/api/admin/settings/alerts",
            new { digestEnabled = true, pendingListingHours = 169, pendingReportHours = 12, pendingProofHours = 6, digestMinIntervalHours = 6 });
        Assert.Equal(HttpStatusCode.BadRequest, put.StatusCode);
    }

    private static User AddUser(Jadded.Persistence.Context.ApplicationDBContext db, DateTime created, string? utm, bool verified = true, string role = UserRoles.User)
    {
        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Person",
            Email = $"{Guid.NewGuid():N}@jadded.eg",
            PasswordHash = "hash",
            Role = role,
            IsActive = true,
            IsEmailVerified = verified,
            SignupUtmSource = utm,
            CreatedAt = created,
            UpdatedAt = created,
        };
        db.Users.Add(user);
        return user;
    }

    private static Listing Published(DiscoveryWorld world, DateTime at)
    {
        var listing = world.AddListing(world.Individual, world.Smouha, "Item");
        listing.FirstPublishedAt = at;
        return listing;
    }

    private static void Reveal(Jadded.Persistence.Context.ApplicationDBContext db, Guid listingId, DateTime at, Guid userId) =>
        db.ListingContactReveals.Add(new ListingContactReveal { ListingId = listingId, UserId = userId, Channel = "Phone", CreatedAt = at });

    private static void Log(Jadded.Persistence.Context.ApplicationDBContext db, Guid actor, string action, string target, DateTime at) =>
        db.AuditLogs.Add(new AuditLogRecord { Id = Guid.NewGuid(), ActorId = actor, Action = action, Target = target, CreatedAt = at, UpdatedAt = at });

    private sealed class FakeHeaders(string language) : Jadded.Application.Common.Interfaces.IRequestHeaderAccessor
    {
        public string? GetHeader(string name) => language;

        public void SetResponseHeader(string name, string value)
        {
        }
    }

    private sealed class FailingSender : IEmailSender
    {
        public bool Fail { get; set; }
        public List<EmailMessage> Sent { get; } = [];

        public Task SendAsync(EmailMessage message, CancellationToken ct = default)
        {
            if (Fail)
            {
                throw new InvalidOperationException("smtp down");
            }

            Sent.Add(message);
            return Task.CompletedTask;
        }

        public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default) =>
            Task.CompletedTask;
    }
}
