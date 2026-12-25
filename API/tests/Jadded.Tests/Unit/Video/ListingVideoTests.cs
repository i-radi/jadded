using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Features.AdminListings;
using Jadded.Application.Features.Files;
using Jadded.Application.Features.Listings;
using Jadded.Application.Files;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Persistence;
using Jadded.Tests.Unit.Discovery;
using Jadded.Tests.Unit.Security;
using Jadded.Tests.Unit.Subscriptions;

namespace Jadded.Tests.Unit.Video;

public sealed class ListingVideoTests
{
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task Upload_StoresAPrivateCleanedFile()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var storage = new FakeFileStorage();

        var response = await Upload(world, storage, VideoFiles.Mp4(20, location: true, metadataTrack: true));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var (key, stored) = Assert.Single(storage.Files);
        Assert.StartsWith($"videos/{world.Individual.Id:N}/", key, StringComparison.Ordinal);
        Assert.EndsWith(".mp4", key, StringComparison.Ordinal);
        Assert.True(PrivateFileKeys.IsPrivate(key));
        Assert.DoesNotContain("31.2156", System.Text.Encoding.Latin1.GetString(stored), StringComparison.Ordinal);
        Assert.Equal(20m, response.Data!.DurationSeconds);
        Assert.Equal(stored.Length, response.Data.SizeBytes);
        Assert.Null((await db.ListingVideos.AsNoTracking().SingleAsync()).ListingId);
    }

    [Fact]
    public async Task Upload_RefusesWithTheContractCodes()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var storage = new FakeFileStorage();

        async Task Refused(HttpStatusCode status, string code, byte[] file, FakeAppSettingsStore? settings = null, FileStorageOptions? options = null)
        {
            var response = await Upload(world, storage, file, settings, options);
            Assert.Equal((status, code), (response.StatusCode, response.ErrorCode));
        }

        await Refused(HttpStatusCode.UnsupportedMediaType, ApiErrorCodes.VideoTypeNotAllowed, "not a video at all"u8.ToArray());
        await Refused(HttpStatusCode.UnsupportedMediaType, ApiErrorCodes.VideoTypeNotAllowed, []);
        await Refused(HttpStatusCode.UnprocessableEntity, ApiErrorCodes.VideoUnreadable, VideoFiles.WebM(seconds: null));
        await Refused(HttpStatusCode.UnprocessableEntity, ApiErrorCodes.VideoTooLong, VideoFiles.Mp4(30.6));
        await Refused(
            HttpStatusCode.RequestEntityTooLarge,
            ApiErrorCodes.VideoTooLarge,
            new byte[(1024 * 1024) + 1],
            new FakeAppSettingsStore().With("Listings.VideoMaxMb", 1));
        await Refused(
            HttpStatusCode.ServiceUnavailable,
            ApiErrorCodes.StorageQuotaExceeded,
            VideoFiles.Mp4(),
            options: new FileStorageOptions { MaxTotalStorageBytes = 1_000, VideoReserveBytes = 900 });
        Assert.Empty(storage.Files);

        // Half a second over the limit is rounding, not a longer video.
        Assert.Equal(HttpStatusCode.Created, (await Upload(world, storage, VideoFiles.Mp4(30.4))).StatusCode);
    }

    [Fact]
    public async Task Upload_LimitsUnattachedAndDailyUploads()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var storage = new FakeFileStorage();
        for (var i = 0; i < 3; i++)
        {
            Assert.Equal(HttpStatusCode.Created, (await Upload(world, storage, VideoFiles.Mp4())).StatusCode);
        }

        Assert.Equal(ApiErrorCodes.VideoUploadLimit, (await Upload(world, storage, VideoFiles.Mp4())).ErrorCode);

        // Attached or purged ones stop counting as waiting, but not against the day.
        foreach (var video in await db.ListingVideos.ToListAsync())
        {
            video.ListingId = Guid.NewGuid();
        }

        for (var i = 0; i < 7; i++)
        {
            db.ListingVideos.Add(Row(world.Individual.Id, Guid.NewGuid(), world.Now, deleted: true));
        }

        await db.SaveChangesAsync();
        var refused = await Upload(world, storage, VideoFiles.Mp4());
        Assert.Equal((HttpStatusCode.TooManyRequests, ApiErrorCodes.VideoUploadLimit), (refused.StatusCode, refused.ErrorCode));

        world.Clock.Advance(TimeSpan.FromHours(25));
        Assert.Equal(HttpStatusCode.Created, (await Upload(world, storage, VideoFiles.Mp4())).StatusCode);
    }

    [Fact]
    public void UpdateBody_TellsAnAbsentVideoFromANullOne()
    {
        var absent = JsonSerializer.Deserialize<UpdateListingBody>("""{"title":"x"}""", Web)!;
        var removed = JsonSerializer.Deserialize<UpdateListingBody>("""{"title":"x","videoId":null}""", Web)!;
        var replaced = JsonSerializer.Deserialize<UpdateListingBody>($$"""{"videoId":"{{Guid.Empty}}"}""", Web)!;

        Assert.False(absent.ChangesVideo);
        Assert.True(removed.ChangesVideo);
        Assert.Null(removed.VideoId);
        Assert.Equal(Guid.Empty, replaced.VideoId);
    }

    [Fact]
    public async Task Update_AddingReviewsAgain_KeepingAndRemovingDoNot()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.Washers.AllowsVideo = true;
        var listing = Approved(world);
        var first = Row(world.Merchant.Id, null, world.Now);
        var second = Row(world.Merchant.Id, null, world.Now);
        db.ListingVideos.AddRange(first, second);
        await db.SaveChangesAsync();

        var added = await Update(world, listing, first.Id, changes: true);
        Assert.True(added.Succeeded, added.Message);
        Assert.Equal(ListingStatuses.PendingReview, added.Data!.Status);
        Assert.True(added.Data.HasVideo);

        await Approve(world, listing.Id);
        var kept = await Update(world, listing, null, changes: false);
        Assert.Equal(ListingStatuses.Approved, kept.Data!.Status);
        Assert.True(kept.Data.HasVideo);

        var replaced = await Update(world, listing, second.Id, changes: true);
        Assert.Equal(ListingStatuses.PendingReview, replaced.Data!.Status);
        Assert.Equal(first.StorageKey, (await db.PendingFileDeletions.AsNoTracking().SingleAsync()).StorageKey);

        await Approve(world, listing.Id);
        var removed = await Update(world, listing, null, changes: true);
        Assert.Equal(ListingStatuses.Approved, removed.Data!.Status);
        Assert.False(removed.Data.HasVideo);
        Assert.Null(removed.Data.VideoRemovedReason);
        Assert.Equal(2, await db.PendingFileDeletions.CountAsync());
    }

    [Fact]
    public async Task Update_RefusesForeignUsedAndDisallowedVideos_ButKeepsOneAlreadyThere()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = Approved(world);
        var mine = Row(world.Merchant.Id, null, world.Now);
        var foreign = Row(world.Individual.Id, null, world.Now);
        var used = Row(world.Merchant.Id, Guid.NewGuid(), world.Now);
        db.ListingVideos.AddRange(mine, foreign, used);
        await db.SaveChangesAsync();

        var disallowed = await Update(world, listing, mine.Id, changes: true);
        Assert.Equal((HttpStatusCode.Conflict, ApiErrorCodes.VideoNotAllowedForCategory), (disallowed.StatusCode, disallowed.ErrorCode));

        world.Washers.AllowsVideo = true;
        await db.SaveChangesAsync();
        foreach (var id in new[] { foreign.Id, used.Id, Guid.NewGuid() })
        {
            var stale = await Update(world, listing, id, changes: true);
            Assert.Equal((HttpStatusCode.UnprocessableEntity, ApiErrorCodes.VideoNotFound), (stale.StatusCode, stale.ErrorCode));
        }

        Assert.True((await Update(world, listing, mine.Id, changes: true)).Succeeded);
        world.Washers.AllowsVideo = false;
        await db.SaveChangesAsync();
        Assert.True((await Update(world, listing, null, changes: false)).Data!.HasVideo);
        Assert.True((await Update(world, listing, mine.Id, changes: true)).Data!.HasVideo);
    }

    [Fact]
    public async Task Playback_IsForEveryoneWhileVisible_ElseOnlyTheSellerAndAdmins()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = Approved(world);
        db.ListingVideos.Add(Row(world.Merchant.Id, listing.Id, world.Now));
        await db.SaveChangesAsync();
        var admin = new TestUser(Guid.NewGuid(), role: UserRoles.Admin);
        var owner = new DiscoveryTestUser(world.Merchant.Id);
        var buyer = new DiscoveryTestUser(world.Buyer.Id);

        async Task<HttpStatusCode> Watch(ICurrentUser user) => (await Link(world, listing.Id, user)).StatusCode;

        var link = (await Link(world, listing.Id, DiscoveryTestUser.Guest)).Data!;
        Assert.Equal(world.Now.AddMinutes(10), link.ExpiresAt);
        Assert.Equal("video/mp4", link.ContentType);
        Assert.StartsWith($"/api/listings/{listing.Id}/video/content?", link.Url, StringComparison.Ordinal);

        listing.Status = ListingStatuses.PendingReview;
        await db.SaveChangesAsync();
        Assert.Equal(HttpStatusCode.NotFound, await Watch(DiscoveryTestUser.Guest));
        Assert.Equal(HttpStatusCode.NotFound, await Watch(buyer));
        Assert.Equal(HttpStatusCode.OK, await Watch(owner));
        Assert.Equal(HttpStatusCode.OK, await Watch(admin));

        listing.IsDeleted = true;
        await db.SaveChangesAsync();
        Assert.Equal(HttpStatusCode.NotFound, await Watch(owner));
        Assert.Equal(HttpStatusCode.OK, await Watch(admin));
    }

    [Fact]
    public void LocalLinks_AreRefusedWhenAlteredOrExpired()
    {
        var video = Guid.NewGuid();
        var now = new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero);
        var url = LocalVideoLinks.Url(Guid.NewGuid(), video, now.UtcDateTime.AddMinutes(10));
        var query = url[(url.IndexOf('?', StringComparison.Ordinal) + 1)..].Split('&').Select(p => p.Split('=')).ToDictionary(p => p[0], p => p[1]);
        var expires = long.Parse(query["expires"], System.Globalization.CultureInfo.InvariantCulture);

        Assert.True(LocalVideoLinks.IsValid(video, expires, query["signature"], now));
        Assert.False(LocalVideoLinks.IsValid(Guid.NewGuid(), expires, query["signature"], now));
        Assert.False(LocalVideoLinks.IsValid(video, expires + 1, query["signature"], now));
        Assert.False(LocalVideoLinks.IsValid(video, expires, null, now));
        Assert.False(LocalVideoLinks.IsValid(video, expires, query["signature"], now.AddMinutes(11)));
    }

    [Fact]
    public async Task AdminRemoval_KeepsTheStatus_TellsTheSeller_AndANewVideoClearsTheReason()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.Washers.AllowsVideo = true;
        var listing = Approved(world);
        db.ListingVideos.Add(Row(world.Merchant.Id, listing.Id, world.Now));
        db.ListingReports.Add(new ListingReport { Id = Guid.NewGuid(), ListingId = listing.Id, ReporterId = world.Buyer.Id, Status = ListingReportStatuses.Open });
        await db.SaveChangesAsync();
        var handler = new RemoveListingVideoHandler(db, new TestUser(Guid.NewGuid(), role: UserRoles.Admin), world.Clock);

        Assert.True((await handler.Handle(new RemoveListingVideoRequest(listing.Id, "Shows a face"), CancellationToken.None)).Succeeded);
        await db.SaveChangesAsync();

        Assert.Equal(ListingStatuses.Approved, listing.Status);
        // An open report makes the file evidence.
        Assert.Equal(world.Now.AddDays(30), (await db.PendingFileDeletions.SingleAsync()).NotBefore);
        Assert.Equal("LISTING_VIDEO_REMOVED", (await db.AuditLogs.SingleAsync()).Action);
        var seen = await ListingMapper_Load(world, listing.Id);
        Assert.False(seen.HasVideo);
        Assert.Equal("Shows a face", seen.VideoRemovedReason);
        Assert.Equal(HttpStatusCode.NotFound, (await handler.Handle(new RemoveListingVideoRequest(listing.Id, "Again please"), CancellationToken.None)).StatusCode);

        var next = Row(world.Merchant.Id, null, world.Now);
        db.ListingVideos.Add(next);
        await db.SaveChangesAsync();
        Assert.True((await Update(world, listing, next.Id, changes: true)).Succeeded);
        Assert.True((await Update(world, listing, null, changes: true)).Succeeded);
        Assert.Null((await ListingMapper_Load(world, listing.Id)).VideoRemovedReason);
    }

    [Fact]
    public async Task Feed_FiltersOnVideo_AndCardsSaySo()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var with = Approved(world);
        var without = Approved(world);
        db.ListingVideos.Add(Row(world.Merchant.Id, with.Id, world.Now));
        db.ListingVideos.Add(Row(world.Merchant.Id, without.Id, world.Now, removed: true));
        await db.SaveChangesAsync();
        var feed = new ListPublicListingsHandler(db, DiscoveryTestUser.Guest, new FakeAppSettingsStore(), world.Clock);

        var all = (await feed.Handle(new ListPublicListingsRequest(), CancellationToken.None)).Data!.Items;
        var filtered = (await feed.Handle(new ListPublicListingsRequest(HasVideo: true), CancellationToken.None)).Data!.Items;

        Assert.Equal([with.Id], all.Where(i => i.HasVideo).Select(i => i.Id));
        Assert.Equal([with.Id], filtered.Select(i => i.Id));
    }

    [Theory]
    [InlineData(ListingStatuses.Approved, null, 0, false, false)]
    [InlineData(ListingStatuses.PendingReview, null, 40, false, false)]
    [InlineData(ListingStatuses.Sold, null, 6, false, false)]
    [InlineData(ListingStatuses.Sold, null, 8, false, true)]
    [InlineData(ListingStatuses.Expired, null, 6, false, false)]
    [InlineData(ListingStatuses.Expired, null, 8, false, true)]
    [InlineData(ListingStatuses.Rejected, ListingRejectionSources.Takedown, 29, false, false)]
    [InlineData(ListingStatuses.Rejected, ListingRejectionSources.Takedown, 31, false, true)]
    [InlineData(ListingStatuses.Rejected, ListingRejectionSources.Reports, 29, false, false)]
    [InlineData(ListingStatuses.Rejected, ListingRejectionSources.Ban, 0, false, true)]
    [InlineData(ListingStatuses.Rejected, ListingRejectionSources.Ban, 0, true, false)]
    [InlineData("deleted", null, 0, false, true)]
    [InlineData("deleted", null, 29, true, false)]
    [InlineData("deleted", null, 31, true, true)]
    public async Task Purge_FollowsTheTimingRules(string state, string? source, int daysAgo, bool reported, bool purged)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = Approved(world);
        var at = world.Now.AddDays(-daysAgo);
        listing.UpdatedAt = at;
        listing.RejectionSource = source;
        if (state == "deleted")
        {
            listing.IsDeleted = true;
        }
        else
        {
            listing.Status = state;
            listing.SoldAt = state == ListingStatuses.Sold ? at : null;
            listing.ExpiresAt = state == ListingStatuses.Expired ? at : listing.ExpiresAt;
        }

        var video = Row(world.Merchant.Id, listing.Id, world.Now.AddDays(-60));
        db.ListingVideos.Add(video);
        if (reported)
        {
            db.ListingReports.Add(new ListingReport { Id = Guid.NewGuid(), ListingId = listing.Id, ReporterId = world.Buyer.Id, Status = ListingReportStatuses.Open });
        }

        await db.SaveChangesAsync();
        // The auditing interceptor is not registered here, so the age set above stays.

        var count = await new VideoPurgeProcessor(db, world.Clock).RunAsync(CancellationToken.None);

        Assert.Equal(purged ? 1 : 0, count);
        var row = await db.ListingVideos.IgnoreQueryFilters().AsNoTracking().SingleAsync();
        Assert.Equal(purged, row.IsDeleted);
        Assert.Equal(purged ? 0 : 100, row.SizeBytes);
        Assert.Equal(purged ? [video.StorageKey] : [], await db.PendingFileDeletions.Select(p => p.StorageKey).ToListAsync());
    }

    [Fact]
    public async Task Purge_DropsUploadsNeverAttached_AndFilePurgeReleasesTheSpace()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var old = Row(world.Merchant.Id, null, world.Now.AddHours(-25));
        var young = Row(world.Merchant.Id, null, world.Now.AddHours(-23));
        var replaced = Row(world.Merchant.Id, Guid.NewGuid(), world.Now, removed: true);
        db.ListingVideos.AddRange(old, young, replaced);
        await PendingFileDeletions.QueueAsync(db, replaced.StorageKey, false, world.Now, world.Now, CancellationToken.None);
        await db.SaveChangesAsync();

        Assert.Equal(1, await new VideoPurgeProcessor(db, world.Clock).RunAsync(CancellationToken.None));
        Assert.Equal(100, (await db.ListingVideos.AsNoTracking().SingleAsync(v => v.Id == replaced.Id)).SizeBytes);
        await new FilePurgeProcessor(db, new FakeFileStorage(), world.Clock).RunAsync(CancellationToken.None);

        Assert.Equal(0, (await db.ListingVideos.AsNoTracking().SingleAsync(v => v.Id == replaced.Id)).SizeBytes);
        Assert.Equal(100, (await db.ListingVideos.AsNoTracking().SingleAsync(v => v.Id == young.Id)).SizeBytes);
    }

    private static ListingVideo Row(Guid owner, Guid? listingId, DateTime createdAt, bool removed = false, bool deleted = false)
    {
        var id = Guid.NewGuid();
        return new ListingVideo
        {
            Id = id, OwnerId = owner, ListingId = listingId, StorageKey = $"videos/{owner:N}/{id:N}.mp4",
            SizeBytes = 100, DurationSeconds = 10, CreatedAt = createdAt, UpdatedAt = createdAt,
            RemovedAt = removed ? createdAt : null, IsDeleted = deleted,
        };
    }

    private static Listing Approved(DiscoveryWorld world)
    {
        var listing = world.AddListing(world.Merchant, world.Smouha, "Washing machine", 100m, world.Washers);
        for (var i = 0; i < 3; i++)
        {
            world.Db.ListingPhotos.Add(new ListingPhoto
            {
                Id = Guid.NewGuid(), ListingId = listing.Id, SortOrder = i, IsCover = i == 0,
                StorageKey = $"listings/{world.Merchant.Id:N}/{listing.Id:N}{i}.jpg", Url = $"https://cdn/{i}.jpg",
            });
        }

        return listing;
    }

    private static async Task Approve(DiscoveryWorld world, Guid listingId)
    {
        var listing = await world.Db.Listings.SingleAsync(l => l.Id == listingId);
        listing.Status = ListingStatuses.Approved;
        listing.ApprovedAt = world.Now;
        listing.ExpiresAt = world.Now.AddDays(20);
        await world.Db.SaveChangesAsync();
        // As between two requests: superseded photo rows are no longer in the context.
        world.Db.ChangeTracker.Clear();
    }

    private static async Task<ListingDetailDto> ListingMapper_Load(DiscoveryWorld world, Guid listingId) =>
        (await new GetManagedListingHandler(world.Db, new DiscoveryTestUser(world.Merchant.Id), world.Clock)
            .Handle(new GetManagedListingRequest(listingId), CancellationToken.None)).Data!;

    private static async Task<Response<ListingDetailDto>> Update(DiscoveryWorld world, Listing listing, Guid? videoId, bool changes)
    {
        var photos = await world.Db.ListingPhotos.AsNoTracking()
            .Where(p => p.ListingId == listing.Id)
            .OrderBy(p => p.SortOrder)
            .Select(p => new ListingPhotoInput(p.StorageKey, p.Url, "image/jpeg", 10, p.IsCover))
            .ToListAsync();

        // The merchant is verified and the price under the cap, so only a video can send it back to review.
        return await new UpdateListingHandler(world.Db, new DiscoveryTestUser(world.Merchant.Id), world.Clock, new FakeFileStorage())
            .Handle(
                new UpdateListingRequest(
                    listing.Id, listing.CategoryId, listing.DistrictId, listing.Title, listing.Description, listing.PriceEgp,
                    false, listing.Condition, null, false, "{}", photos, videoId, changes),
                CancellationToken.None);
    }

    private static Task<Response<ListingVideoLinkDto>> Link(DiscoveryWorld world, Guid listingId, ICurrentUser user) =>
        new GetListingVideoHandler(world.Db, user, new FakeFileStorage(), Options.Create(new FileStorageOptions()), world.Clock)
            .Handle(new GetListingVideoRequest(listingId), CancellationToken.None);

    private static Task<Response<UploadListingVideoResponse>> Upload(
        DiscoveryWorld world,
        FakeFileStorage storage,
        byte[] file,
        FakeAppSettingsStore? settings = null,
        FileStorageOptions? options = null) =>
        new UploadListingVideoHandler(
                storage,
                new DiscoveryTestUser(world.Individual.Id),
                world.Db,
                settings ?? new FakeAppSettingsStore(),
                Options.Create(options ?? new FileStorageOptions()),
                world.Clock)
            .Handle(new UploadListingVideoRequest(new MemoryStream(file), file.Length), CancellationToken.None);
}
