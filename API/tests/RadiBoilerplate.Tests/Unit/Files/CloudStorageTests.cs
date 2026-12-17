using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using RadiBoilerplate.Application.Files;
using RadiBoilerplate.Infrastructure.Files;

namespace RadiBoilerplate.Tests.Unit.Files;

public sealed class CloudStorageTests
{
    [Fact]
    public async Task LocalFileStorage_SavesReadsDeletesAndBlocksTraversal()
    {
        var tempDir = Path.Combine(Path.GetTempPath(), $"radi-storage-{Guid.NewGuid():N}");
        try
        {
            var storage = new LocalFileStorage(Options.Create(new FileStorageOptions
            {
                Provider = "local",
                LocalRoot = tempDir,
                PublicBaseUrl = "https://cdn.example.com",
            }));

            await using (var input = new MemoryStream(Encoding.UTF8.GetBytes("hello r2")))
            {
                await storage.SaveAsync("docs/test.txt", input, "text/plain");
            }

            await using (var read = await storage.OpenReadAsync("docs/test.txt"))
            {
                Assert.NotNull(read);
                using var sr = new StreamReader(read);
                Assert.Equal("hello r2", await sr.ReadToEndAsync());
            }

            Assert.Equal("https://cdn.example.com/docs/test.txt", storage.GetPublicUrl("docs/test.txt"));
            Assert.Null(storage.CreatePresignedUpload("docs/test.txt", "text/plain", TimeSpan.FromMinutes(10)));

            await Assert.ThrowsAsync<InvalidOperationException>(() => storage.OpenReadAsync("../../etc/passwd"));

            await storage.DeleteAsync("docs/test.txt");
            Assert.Null(await storage.OpenReadAsync("docs/test.txt"));
        }
        finally
        {
            if (Directory.Exists(tempDir))
            {
                Directory.Delete(tempDir, recursive: true);
            }
        }
    }

    [Fact]
    public void R2FileStorage_GeneratesPresignedUploadAndDownloadUrlsForCloudflareEndpoint()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        using var r2 = new R2FileStorage(Options.Create(new FileStorageOptions
        {
            Provider = "r2",
            PublicBaseUrl = "https://media.radi.dev",
            R2 = new R2StorageOptions
            {
                AccountId = "acc1234567890",
                Bucket = "radi-assets",
                AccessKeyId = "test-access-key",
                SecretAccessKey = "test-secret-key",
            },
        }), clock);

        Assert.False(r2.IsTracking);
        var upload = r2.CreatePresignedUpload("products/img.png", "image/png", TimeSpan.FromMinutes(15));
        Assert.NotNull(upload);
        Assert.Contains("acc1234567890.r2.cloudflarestorage.com", upload.Url, StringComparison.Ordinal);
        Assert.Equal("PUT", upload.Method);

        var downloadUrl = r2.CreatePresignedDownload("products/img.png", TimeSpan.FromMinutes(10));
        Assert.NotNull(downloadUrl);
        Assert.Contains("acc1234567890.r2.cloudflarestorage.com", downloadUrl, StringComparison.Ordinal);
        Assert.Equal("https://media.radi.dev/products/img.png", r2.GetPublicUrl("products/img.png"));
    }

    [Fact]
    public void R2FileStorage_ThrowsWhenConfigMissing()
    {
        Assert.Throws<InvalidOperationException>(() =>
            new R2FileStorage(Options.Create(new FileStorageOptions { Provider = "r2" }), TimeProvider.System));
    }
}
