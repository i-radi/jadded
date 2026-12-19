using System.Net;
using System.Text;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Application.Files;
using Jadded.Domain.Commons;

namespace Jadded.Tests.Unit.Listings;

public sealed class UploadListingMediaTests
{
    private static readonly byte[] JpegHeader = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10];
    private static readonly byte[] PngHeader = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D];
    private static readonly byte[] WebpHeader = [(byte)'R', (byte)'I', (byte)'F', (byte)'F', 0x24, 0x00, 0x00, 0x00, (byte)'W', (byte)'E', (byte)'B', (byte)'P'];

    [Fact]
    public async Task Handle_ValidJpegPngWebp_SavesUnderUserPrefixAndReturnsUrls()
    {
        var userId = Guid.NewGuid();
        var storage = new FakeFileStorage();
        var handler = new UploadListingMediaHandler(storage, new TestCurrentUser(userId, "seller@jadded.eg"));

        var files = new List<ListingMediaFileInput>
        {
            new("photo1.jpg", new MemoryStream(JpegHeader), JpegHeader.Length),
            new("photo2.png", new MemoryStream(PngHeader), PngHeader.Length),
            new("photo3.webp", new MemoryStream(WebpHeader), WebpHeader.Length),
        };

        var res = await handler.Handle(new UploadListingMediaRequest(files), CancellationToken.None);

        Assert.True(res.Succeeded);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        Assert.Equal(3, res.Data!.Files.Count);

        var expectedPrefix = $"listings/{userId:N}/";
        Assert.Equal("image/jpeg", res.Data.Files[0].ContentType);
        Assert.EndsWith(".jpg", res.Data.Files[0].StorageKey);
        Assert.StartsWith(expectedPrefix, res.Data.Files[0].StorageKey);
        Assert.Equal($"https://cdn.jadded.eg/{res.Data.Files[0].StorageKey}", res.Data.Files[0].Url);

        Assert.Equal("image/png", res.Data.Files[1].ContentType);
        Assert.EndsWith(".png", res.Data.Files[1].StorageKey);

        Assert.Equal("image/webp", res.Data.Files[2].ContentType);
        Assert.EndsWith(".webp", res.Data.Files[2].StorageKey);
        Assert.Equal(3, storage.SavedKeys.Count);
    }

    [Fact]
    public async Task Handle_EmptyOrOver8Files_Returns422ListingMinPhotosRequired()
    {
        var storage = new FakeFileStorage();
        var handler = new UploadListingMediaHandler(storage, new TestCurrentUser(Guid.NewGuid(), "seller@jadded.eg"));

        var emptyRes = await handler.Handle(new UploadListingMediaRequest([]), CancellationToken.None);
        Assert.False(emptyRes.Succeeded);
        Assert.Equal((HttpStatusCode)422, emptyRes.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingMinPhotosRequired, emptyRes.ErrorCode);

        var nineFiles = Enumerable.Range(0, 9)
            .Select(i => new ListingMediaFileInput($"p{i}.jpg", new MemoryStream(JpegHeader), JpegHeader.Length))
            .ToList();
        var overRes = await handler.Handle(new UploadListingMediaRequest(nineFiles), CancellationToken.None);
        Assert.False(overRes.Succeeded);
        Assert.Equal((HttpStatusCode)422, overRes.StatusCode);
        Assert.Equal(ApiErrorCodes.ListingMinPhotosRequired, overRes.ErrorCode);
    }

    [Fact]
    public async Task Handle_ZeroByteOrOver5MbFile_Returns422FileTooLarge()
    {
        var storage = new FakeFileStorage();
        var handler = new UploadListingMediaHandler(storage, new TestCurrentUser(Guid.NewGuid(), "seller@jadded.eg"));

        var zeroByte = await handler.Handle(
            new UploadListingMediaRequest([new ListingMediaFileInput("empty.jpg", new MemoryStream([]), 0)]),
            CancellationToken.None);
        Assert.False(zeroByte.Succeeded);
        Assert.Equal((HttpStatusCode)422, zeroByte.StatusCode);
        Assert.Equal(ApiErrorCodes.FileTooLarge, zeroByte.ErrorCode);

        var over5Mb = await handler.Handle(
            new UploadListingMediaRequest([new ListingMediaFileInput("huge.jpg", new MemoryStream(JpegHeader), UploadListingMediaHandler.MaxFileSizeBytes + 1)]),
            CancellationToken.None);
        Assert.False(over5Mb.Succeeded);
        Assert.Equal((HttpStatusCode)422, over5Mb.StatusCode);
        Assert.Equal(ApiErrorCodes.FileTooLarge, over5Mb.ErrorCode);
    }

    [Fact]
    public async Task Handle_SpoofedNonImageBytes_Returns422InvalidFileType()
    {
        var storage = new FakeFileStorage();
        var handler = new UploadListingMediaHandler(storage, new TestCurrentUser(Guid.NewGuid(), "seller@jadded.eg"));
        var spoofBytes = Encoding.UTF8.GetBytes("<script>alert('xss')</script>");

        var res = await handler.Handle(
            new UploadListingMediaRequest([new ListingMediaFileInput("fake.jpg", new MemoryStream(spoofBytes), spoofBytes.Length)]),
            CancellationToken.None);

        Assert.False(res.Succeeded);
        Assert.Equal((HttpStatusCode)422, res.StatusCode);
        Assert.Equal(ApiErrorCodes.InvalidFileType, res.ErrorCode);
        Assert.Empty(storage.SavedKeys);
    }

    private sealed class TestCurrentUser(Guid id, string email) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => email;
        public Guid? SessionId => null;
    }

    private sealed class FakeFileStorage : IFileStorage
    {
        public List<string> SavedKeys { get; } = [];

        public Task<string> SaveAsync(string key, Stream content, string contentType, CancellationToken cancellationToken = default)
        {
            SavedKeys.Add(key);
            return Task.FromResult(key);
        }

        public Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken = default) => Task.FromResult<Stream?>(null);
        public Task DeleteAsync(string key, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public UploadTicket? CreatePresignedUpload(string key, string contentType, TimeSpan lifetime) => null;
        public string? CreatePresignedDownload(string key, TimeSpan lifetime) => null;
        public string? GetPublicUrl(string key) => $"https://cdn.jadded.eg/{key}";
    }
}
