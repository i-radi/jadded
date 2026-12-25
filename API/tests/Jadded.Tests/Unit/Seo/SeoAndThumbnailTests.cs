using System.Buffers.Binary;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Amazon.S3;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using SkiaSharp;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.AdminCategories;
using Jadded.Application.Features.AdminListings;
using Jadded.Application.Features.AdminModeration;
using Jadded.Application.Features.Files;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Seo;
using Jadded.Application.Files;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Infrastructure.Files;
using Jadded.Tests.Unit.Discovery;
using Jadded.Tests.Unit.Security;
using Jadded.Tests.Unit.Subscriptions;
using static Jadded.Tests.Unit.Auth.AuthEndToEndHttpTests;

namespace Jadded.Tests.Unit.Seo;

public sealed class SeoAndThumbnailTests
{
    private static readonly string[] PersonalWords = ["Seller", "Phone", "Email", "Description", "User"];

    [Fact]
    public async Task Sanitize_TurnsThePhotoUpright_AndDropsAllMetadata()
    {
        using var images = new SkiaImageProcessor();
        // 1200 x 600 stored sideways: orientation 6 means "rotate 90 degrees clockwise to view".
        var original = WithExif(Photo(1200, 600, SKEncodedImageFormat.Jpeg), orientation: 6);

        var result = await images.SanitizeAsync(original, "image/jpeg", withThumbnail: true, CancellationToken.None);

        Assert.Equal(ImageProcessStatus.Ok, result.Status);
        using var stored = SKBitmap.Decode(result.Content);
        Assert.Equal((600, 1200), (stored.Width, stored.Height));
        // The red left half of the stored pixels is the top once upright.
        Assert.True(stored.GetPixel(300, 100).Red > 200);
        Assert.True(stored.GetPixel(300, 1100).Blue > 200);
        using var thumbnail = SKBitmap.Decode(result.Thumbnail);
        Assert.Equal((320, 640), (thumbnail.Width, thumbnail.Height));

        foreach (var bytes in new[] { result.Content, result.Thumbnail! })
        {
            var text = Encoding.Latin1.GetString(bytes);
            Assert.DoesNotContain("Exif", text, StringComparison.Ordinal);
            Assert.DoesNotContain("SECRET-GPS", text, StringComparison.Ordinal);
            Assert.DoesNotContain("ICC_PROFILE", text, StringComparison.Ordinal);
        }
    }

    [Theory]
    [InlineData(1, 0, 0)]
    [InlineData(2, 39, 0)]
    [InlineData(3, 39, 19)]
    [InlineData(4, 0, 19)]
    [InlineData(5, 0, 0)]
    [InlineData(6, 19, 0)]
    [InlineData(7, 19, 39)]
    [InlineData(8, 0, 39)]
    public async Task Sanitize_AppliesEveryOrientation(int orientation, int x, int y)
    {
        using var images = new SkiaImageProcessor();
        using var bitmap = new SKBitmap(40, 20);
        using (var canvas = new SKCanvas(bitmap))
        {
            canvas.Clear(SKColors.Blue);
            using var red = new SKPaint { Color = SKColors.Red };
            canvas.DrawRect(0, 0, 8, 8, red);
        }

        using var data = bitmap.Encode(SKEncodedImageFormat.Jpeg, 100);

        var result = await images.SanitizeAsync(WithExif(data.ToArray(), orientation), "image/jpeg", false, CancellationToken.None);

        // Where the red corner of the stored pixels ends up.
        using var upright = SKBitmap.Decode(result.Content);
        var corner = upright.GetPixel(Math.Clamp(x, 3, upright.Width - 4), Math.Clamp(y, 3, upright.Height - 4));
        Assert.True(corner.Red > 180 && corner.Blue < 90, $"orientation {orientation}: {corner}");
    }

    [Fact]
    public async Task Sanitize_KeepsTheFormat_AndRefusesBadOrHugeImages()
    {
        using var images = new SkiaImageProcessor();

        foreach (var (format, type) in new[] { (SKEncodedImageFormat.Png, "image/png"), (SKEncodedImageFormat.Webp, "image/webp") })
        {
            var result = await images.SanitizeAsync(Photo(50, 40, format), type, true, CancellationToken.None);
            using var codec = SKCodec.Create(new MemoryStream(result.Content));
            Assert.Equal(format, codec.EncodedFormat);
            using var thumbnail = SKBitmap.Decode(result.Thumbnail);
            Assert.Equal(50, thumbnail.Width); // never enlarged
        }

        byte[] broken = [0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0];
        Assert.Equal(ImageProcessStatus.Invalid, (await images.SanitizeAsync(broken, "image/jpeg", true, CancellationToken.None)).Status);
        Assert.Null(await images.CreateThumbnailAsync(broken, CancellationToken.None));
        var wide = await images.SanitizeAsync(Photo(8001, 2, SKEncodedImageFormat.Png), "image/png", true, CancellationToken.None);
        Assert.Equal(ImageProcessStatus.DimensionsTooLarge, wide.Status);
    }

    [Fact]
    public async Task Upload_Attach_Quota_AndPurge_HandleTheThumbnail()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        using var images = new SkiaImageProcessor();
        var storage = new FakeFileStorage();
        var photo = Photo(900, 900, SKEncodedImageFormat.Jpeg);
        var options = new FileStorageOptions { MaxTotalStorageBytes = 10_000_000 };
        var upload = new UploadListingMediaHandler(
            storage, new TestUser(world.Individual.Id), db, images, Options.Create(options), NullLogger<UploadListingMediaHandler>.Instance);

        Task<Jadded.Application.Common.Bases.Response<UploadListingMediaResponse>> Upload(byte[] bytes) =>
            upload.Handle(new UploadListingMediaRequest([new("p.jpg", new MemoryStream(bytes), bytes.Length)]), CancellationToken.None);

        var bad = await Upload([0xFF, 0xD8, 0xFF, 0xE0, 0, 0]);
        Assert.Equal(ApiErrorCodes.InvalidFileType, bad.ErrorCode);
        Assert.Empty(storage.Files);

        var item = (await Upload(photo)).Data!.Files.Single();
        var thumbnailKey = ListingThumbnails.KeyFor(item.StorageKey);
        Assert.Equal(storage.Files[item.StorageKey].Length, item.SizeBytes);
        Assert.Contains(thumbnailKey, storage.Files.Keys);

        var listing = world.AddListing(world.Individual, world.Smouha, "Sofa");
        var row = new ListingPhoto { Id = Guid.NewGuid(), ListingId = listing.Id, StorageKey = item.StorageKey, Url = item.Url, SizeBytes = item.SizeBytes };
        await ListingThumbnails.AttachAsync(storage, [row], CancellationToken.None);
        db.ListingPhotos.Add(row);
        await db.SaveChangesAsync();
        Assert.Equal(thumbnailKey, row.ThumbnailStorageKey);
        Assert.Equal($"/api/listings/media/{thumbnailKey["listings/".Length..]}", row.ThumbnailUrl);
        Assert.Equal(storage.Files[thumbnailKey].Length, row.ThumbnailSizeBytes);

        // The admin tables and detail carry it too.
        listing.Status = ListingStatuses.PendingReview;
        await db.SaveChangesAsync();
        var table = await new ListAdminListingsPagedHandler(db, world.Clock)
            .Handle(new ListAdminListingsPagedRequest(1, 10, null, null, null, null), CancellationToken.None);
        var queue = await new ListModerationQueuePagedHandler(db, new FakeAppSettingsStore(), world.Clock)
            .Handle(new ListModerationQueuePagedRequest(1, 10, null, null, null, null), CancellationToken.None);
        var detail = await new GetAdminListingHandler(db, world.Clock)
            .Handle(new GetAdminListingRequest(listing.Id), CancellationToken.None);
        Assert.Equal(row.ThumbnailUrl, Assert.Single(table.Data!.Items).CoverThumbnailUrl);
        Assert.Equal(row.ThumbnailUrl, Assert.Single(queue.Data!.Items).CoverThumbnailUrl);
        Assert.Equal(row.ThumbnailUrl, Assert.Single(detail.Data!.Photos).ThumbnailUrl);

        options.MaxTotalStorageBytes = row.SizeBytes + row.ThumbnailSizeBytes + photo.Length - 1;
        Assert.Equal(ApiErrorCodes.StorageQuotaExceeded, (await Upload(photo)).ErrorCode);

        await PendingFileDeletions.QueueAsync(db, item.StorageKey, false, world.Now, world.Now, CancellationToken.None);
        await db.SaveChangesAsync();
        await new FilePurgeProcessor(db, storage, world.Clock).RunAsync(CancellationToken.None);
        Assert.Empty(storage.Files);
        Assert.Equal((0L, 0L), (row.SizeBytes, row.ThumbnailSizeBytes));
    }

    [Fact]
    public async Task Backfill_MakesMissingThumbnails_AndSkipsBrokenOnesForGood()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        using var images = new SkiaImageProcessor();
        var storage = new FakeFileStorage();
        var listing = world.AddListing(world.Individual, world.Smouha, "Sofa");
        var good = $"listings/{world.Individual.Id:N}/{Guid.NewGuid():N}.jpg";
        var missing = $"listings/{world.Individual.Id:N}/{Guid.NewGuid():N}.jpg";
        storage.Files[good] = Photo(800, 400, SKEncodedImageFormat.Jpeg);
        foreach (var key in new[] { good, missing })
        {
            db.ListingPhotos.Add(new ListingPhoto { Id = Guid.NewGuid(), ListingId = listing.Id, StorageKey = key, Url = key });
        }

        await db.SaveChangesAsync();
        var backfill = new ThumbnailBackfillProcessor(db, storage, images, NullLogger<ThumbnailBackfillProcessor>.Instance);

        Assert.Equal(1, await backfill.RunAsync(CancellationToken.None));
        Assert.Equal(0, await backfill.RunAsync(CancellationToken.None));

        var rows = await db.ListingPhotos.ToDictionaryAsync(p => p.StorageKey);
        Assert.NotNull(rows[good].ThumbnailUrl);
        Assert.Equal(string.Empty, rows[missing].ThumbnailStorageKey);
        Assert.Null(rows[missing].ThumbnailUrl);
    }

    [Fact]
    public async Task Landing_AndResolve_CountVisibleListings_AndFollowRenames()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.AddListing(world.Merchant, world.Smouha, "Washer", category: world.Washers);
        world.AddListing(world.Individual, world.Smouha, "Fridge", category: world.Fridges);
        world.AddListing(world.BannedSeller, world.Smouha, "Hidden");
        world.AddListing(world.Individual, world.InactiveDistrict, "Hidden too");
        await db.SaveChangesAsync();

        var landing = (await new GetSeoLandingHandler(db, world.Clock).Handle(new GetSeoLandingRequest(), CancellationToken.None)).Data!;

        Assert.Equal(["appliances:2", "fridges:1", "washers:1"], landing.Categories.Select(c => $"{c.Slug}:{c.Count}").Order().ToArray());
        Assert.Equal("appliances", landing.Categories.Single(c => c.Slug == "washers").ParentSlug);
        var district = Assert.Single(landing.Districts);
        Assert.Equal(("smouha", 2, "alexandria"), (district.Slug, district.Count, district.Governorate.Slug));
        Assert.Equal(3, landing.Combos.Count);
        Assert.Equal(2, landing.Combos.Single(c => c.CategorySlug == "appliances").Count);

        var admin = new TestUser(Guid.NewGuid(), role: "Admin");
        var rename = await new UpdateCategoryHandler(db, admin, world.Clock).Handle(
            new UpdateCategoryRequest(world.Washers.Id, world.Appliances.Id, "غسالات", "Washers", "washing-machines", null, "{\"fields\":[]}", 0, 0, false),
            CancellationToken.None);
        Assert.True(rename.Succeeded);

        var resolve = new ResolveSeoSlugsHandler(db, world.Clock);
        Task<Jadded.Application.Common.Bases.Response<SeoResolveDto>> Resolve(string? category, string? slug) =>
            resolve.Handle(new ResolveSeoSlugsRequest(category, slug), CancellationToken.None);

        var old = (await Resolve("washers", "SMOUHA")).Data!;
        Assert.Equal(("washing-machines", "smouha", 1, world.Washers.Id), (old.CanonicalCategorySlug, old.CanonicalDistrictSlug, old.Count, old.CategoryId!.Value));
        Assert.Equal(2, (await Resolve("appliances", null)).Data!.Count);
        Assert.Equal(ApiErrorCodes.CategoryNotFound, (await Resolve("nothing", null)).ErrorCode);
        Assert.Equal(ApiErrorCodes.DistrictNotFound, (await Resolve(null, "inactive")).ErrorCode);

        // Taking the old slug back ends the redirect.
        await new UpdateCategoryHandler(db, admin, world.Clock).Handle(
            new UpdateCategoryRequest(world.Washers.Id, world.Appliances.Id, "غسالات", "Washers", "washers", null, "{\"fields\":[]}", 0, 0, false),
            CancellationToken.None);
        Assert.Equal("washing-machines", (await db.SlugRedirects.SingleAsync()).OldSlug);

        var listings = (await new ListSeoListingsHandler(db, world.Clock).Handle(new ListSeoListingsRequest(2, 1), CancellationToken.None)).Data!;
        Assert.Equal((2, 1), (listings.TotalCount, listings.Items.Count));
        var beyond = await new ListSeoListingsHandler(db, world.Clock).Handle(new ListSeoListingsRequest(int.MaxValue, 5000), CancellationToken.None);
        Assert.Empty(beyond.Data!.Items);
    }

    [Fact]
    public async Task Unavailable_CoversRecentSoldAndExpiredOnly_WithSimilarListings()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;

        Listing Add(string title, string status, int days, User? seller = null)
        {
            var listing = world.AddListing(seller ?? world.Individual, world.Smouha, title);
            listing.Status = status;
            listing.SoldAt = status == ListingStatuses.Sold ? world.Now.AddDays(-days) : null;
            listing.ExpiresAt = world.Now.AddDays(-days);
            return listing;
        }

        var sold = Add("Sold", ListingStatuses.Sold, 89);
        var lapsed = Add("Lapsed", ListingStatuses.Approved, 1);
        var expired = Add("Expired", ListingStatuses.Expired, 10);
        var deleted = Add("Deleted", ListingStatuses.Sold, 1);
        deleted.IsDeleted = true;
        var hidden = new[]
        {
            Add("Old", ListingStatuses.Sold, 91), Add("Rejected", ListingStatuses.Rejected, 1), Add("Draft", ListingStatuses.Draft, 1),
            Add("Banned", ListingStatuses.Sold, 1, world.BannedSeller), deleted,
        };
        var merchant = world.AddListing(world.Merchant, world.Smouha, "Merchant fridge", createdHoursAgo: 1);
        var individual = world.AddListing(world.Individual, world.SidiGaber, "Individual fridge", createdHoursAgo: 5);
        var sibling = world.AddListing(world.Individual, world.Smouha, "Washer", category: world.Washers);
        var tooFar = world.AddListing(world.Individual, world.BorgElArab, "Far fridge");
        var blocked = world.AddListing(world.ProSeller, world.Smouha, "Blocked fridge");
        db.UserBlocks.Add(new UserBlock { BlockerId = world.Buyer.Id, BlockedId = world.ProSeller.Id });
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var handler = new GetUnavailableListingHandler(db, new TestUser(world.Buyer.Id), new FakeAppSettingsStore(), world.Clock);
        Task<Jadded.Application.Common.Bases.Response<UnavailableListingDto>> Get(Guid id) =>
            handler.Handle(new GetUnavailableListingRequest(id), CancellationToken.None);

        var result = (await Get(sold.Id)).Data!;
        Assert.Equal(("sold", "Sold", "fridges", "smouha"), (result.State, result.Title, result.CategorySlug, result.DistrictSlug));
        Assert.Equal([individual.Id, merchant.Id, sibling.Id], result.Similar.Select(x => x.Id).ToArray());
        Assert.DoesNotContain(tooFar.Id, result.Similar.Select(x => x.Id));
        Assert.DoesNotContain(blocked.Id, result.Similar.Select(x => x.Id));
        Assert.Equal("expired", (await Get(lapsed.Id)).Data!.State);
        Assert.Equal("expired", (await Get(expired.Id)).Data!.State);
        foreach (var listing in hidden.Append(merchant))
        {
            Assert.Equal(ApiErrorCodes.ListingNotFound, (await Get(listing.Id)).ErrorCode);
        }
    }

    [Fact]
    public void SeoResponses_CarryNoSellerOrContactFields()
    {
        var names = new[] { typeof(SeoLandingDto), typeof(SeoCategoryDto), typeof(SeoDistrictDto), typeof(SeoComboDto), typeof(SeoResolveDto), typeof(SeoListingDto), typeof(UnavailableListingDto) }
            .SelectMany(t => t.GetProperties().Select(p => p.Name));

        Assert.DoesNotContain(names, n => PersonalWords.Any(bad => n.Contains(bad, StringComparison.OrdinalIgnoreCase)));
    }

    [Fact]
    public async Task R2_MarksPublicMediaImmutable_ButNotPrivateFiles()
    {
        var s3 = FakeS3.Create(out var fake);
        var options = Options.Create(new FileStorageOptions
        {
            R2 = new R2StorageOptions { AccountId = "a", Bucket = "public", AccessKeyId = "k", SecretAccessKey = "s", PrivateBucket = "private" },
        });
        using var r2 = new R2FileStorage(options, TimeProvider.System, s3);

        foreach (var key in new[] { "listings/a/b.jpg", "avatars/a/b.jpg", "payment-proofs/a/b.jpg" })
        {
            await r2.SaveAsync(key, new MemoryStream([1]), "image/jpeg");
        }

        Assert.Equal("public, max-age=31536000, immutable", fake.CacheControls["listings/a/b.jpg"]);
        Assert.Equal("public, max-age=31536000, immutable", fake.CacheControls["avatars/a/b.jpg"]);
        Assert.Null(fake.CacheControls["payment-proofs/a/b.jpg"]);
    }

    [Fact]
    public async Task Http_ServesSeoAnonymously_AndThumbnailFiles()
    {
        await using var factory = new InMemoryAuthApiFactory();
        var client = factory.CreateClient();

        var landing = await client.GetAsync("/api/seo/landing");
        Assert.Equal(HttpStatusCode.OK, landing.StatusCode);
        var listings = (await client.GetFromJsonAsync<JsonElement>("/api/seo/listings?page=1&pageSize=5000")).GetProperty("data");
        Assert.Equal(0, listings.GetProperty("totalCount").GetInt32());
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/seo/resolve?category=nope")).StatusCode);
        Assert.Equal((HttpStatusCode)422, (await client.GetAsync("/api/seo/resolve")).StatusCode);
        var unavailable = await client.GetAsync($"/api/listings/{Guid.NewGuid()}/unavailable");
        Assert.Contains(ApiErrorCodes.ListingNotFound, await unavailable.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        var storage = (IFileStorage)factory.Services.GetService(typeof(IFileStorage))!;
        var owner = Guid.NewGuid().ToString("N");
        var file = $"{Guid.NewGuid():N}_t.jpg";
        await storage.SaveAsync($"listings/{owner}/{file}", new MemoryStream([1, 2, 3]), "image/jpeg");
        try
        {
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/listings/media/{owner}/{file}")).StatusCode);
        }
        finally
        {
            await storage.DeleteAsync($"listings/{owner}/{file}");
        }
    }

    /// <summary>Left half red, right half blue.</summary>
    private static byte[] Photo(int width, int height, SKEncodedImageFormat format)
    {
        using var bitmap = new SKBitmap(width, height);
        using (var canvas = new SKCanvas(bitmap))
        {
            canvas.Clear(SKColors.Blue);
            using var red = new SKPaint { Color = SKColors.Red };
            canvas.DrawRect(0, 0, width / 2f, height, red);
        }

        using var data = bitmap.Encode(format, 95);
        return data.ToArray();
    }

    /// <summary>Inserts an EXIF block with an orientation and a recognisable text after the JPEG marker.</summary>
    private static byte[] WithExif(byte[] jpeg, int orientation)
    {
        var tiff = new byte[26];
        "II"u8.CopyTo(tiff);
        BinaryPrimitives.WriteUInt16LittleEndian(tiff.AsSpan(2), 42);
        BinaryPrimitives.WriteUInt32LittleEndian(tiff.AsSpan(4), 8);
        BinaryPrimitives.WriteUInt16LittleEndian(tiff.AsSpan(8), 1);
        BinaryPrimitives.WriteUInt16LittleEndian(tiff.AsSpan(10), 0x0112);
        BinaryPrimitives.WriteUInt16LittleEndian(tiff.AsSpan(12), 3);
        BinaryPrimitives.WriteUInt32LittleEndian(tiff.AsSpan(14), 1);
        BinaryPrimitives.WriteUInt16LittleEndian(tiff.AsSpan(18), (ushort)orientation);

        byte[] body = [.. "Exif\0\0"u8, .. tiff, .. "SECRET-GPS"u8];
        var length = body.Length + 2;
        return [.. jpeg[..2], 0xFF, 0xE1, (byte)(length >> 8), (byte)length, .. body, .. jpeg[2..]];
    }
}
