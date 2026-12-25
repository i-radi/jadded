using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Reflection;
using System.Text.Json;
using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Files;
using Jadded.Application.Features.Subscriptions;
using Jadded.Application.Files;
using Jadded.Domain.Commons;
using Jadded.Domain.Files;
using Jadded.Domain.Listings;
using Jadded.Infrastructure.Files;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Auth;
using Jadded.Tests.Unit.Discovery;
using Jadded.Tests.Unit.Subscriptions;

namespace Jadded.Tests.Unit.Security;

public sealed class PrivateFileTests
{
    private const string Proof = "payment-proofs/0123456789abcdef0123456789abcdef/abcdefabcdefabcdefabcdefabcdefab.png";

    [Fact]
    public async Task Providers_NeverGiveAPrivateKeyAPublicUrl()
    {
        var options = Options.Create(new FileStorageOptions
        {
            PublicBaseUrl = "https://cdn.jadded.eg",
            LocalRoot = Path.Combine(Path.GetTempPath(), $"jadded-{Guid.NewGuid():N}"),
            R2 = new R2StorageOptions { AccountId = "a", Bucket = "public", AccessKeyId = "k", SecretAccessKey = "s", PrivateBucket = "private" },
            S3 = new S3StorageOptions { Bucket = "public", Region = "eu-central-1", AccessKeyId = "k", SecretAccessKey = "s" },
        });
        using var r2 = new R2FileStorage(options, TimeProvider.System);
        using var s3 = new S3FileStorage(options, TimeProvider.System);
        IFileStorage[] providers = [r2, s3, new LocalFileStorage(options)];

        foreach (var storage in providers)
        {
            Assert.Null(storage.GetPublicUrl(Proof));
            Assert.NotNull(storage.GetPublicUrl("listings/a/b.jpg"));
        }

        // No private bucket: nothing private is ever written to the public one.
        await Assert.ThrowsAsync<PrivateStorageUnconfiguredException>(
            () => s3.SaveAsync(Proof, new MemoryStream([1]), "image/png"));
        Assert.Null(s3.CreatePresignedUpload(Proof, "image/png", TimeSpan.FromMinutes(5)));
    }

    [Fact]
    public async Task Router_ReadsOldObjects_ThenMovesThem_Idempotently()
    {
        var s3 = FakeS3.Create(out var fake);
        fake.Buckets["public"] = new(StringComparer.Ordinal) { [Proof] = [1, 2, 3], ["listings/a/b.jpg"] = [4] };
        using var storage = R2(s3, "private");

        Assert.NotNull(await storage.OpenReadAsync(Proof));
        Assert.Equal(new PrivateFileMoveResult(1, 0), await storage.MoveToPrivateAsync());
        Assert.Equal(new PrivateFileMoveResult(0, 0), await storage.MoveToPrivateAsync());

        Assert.Equal(new byte[] { 1, 2, 3 }, fake.Buckets["private"][Proof]);
        Assert.Equal(["listings/a/b.jpg"], fake.Buckets["public"].Keys);
        Assert.NotNull(await storage.OpenReadAsync(Proof));
        Assert.Equal([Proof], await storage.ListKeysAsync("payment-proofs/"));

        await storage.DeleteAsync(Proof);
        Assert.Empty(fake.Buckets["private"]);
    }

    [Fact]
    public async Task Router_KeepsThePublicCopy_WhenThePrivateOneIsIncomplete()
    {
        var s3 = FakeS3.Create(out var fake);
        fake.Buckets["public"] = new(StringComparer.Ordinal) { [Proof] = [1, 2, 3] };
        fake.TruncateWrites = true;
        using var storage = R2(s3, "private");

        Assert.Equal(new PrivateFileMoveResult(0, 1), await storage.MoveToPrivateAsync());
        Assert.True(fake.Buckets["public"].ContainsKey(Proof));
    }

    [Theory]
    [InlineData("")]
    [InlineData("PUBLIC")]
    public async Task Router_WithoutAUsablePrivateBucket_RefusesWritesAndMovesNothing(string privateBucket)
    {
        var s3 = FakeS3.Create(out var fake);
        fake.Buckets["public"] = new(StringComparer.Ordinal) { [Proof] = [1] };
        using var storage = R2(s3, privateBucket);

        await Assert.ThrowsAsync<PrivateStorageUnconfiguredException>(
            () => storage.SaveAsync(Proof, new MemoryStream([1]), "image/png"));
        Assert.Equal(new PrivateFileMoveResult(0, 0), await storage.MoveToPrivateAsync());

        var handler = new UploadPaymentProofScreenshotHandler(storage, new DiscoveryTestUser(Guid.NewGuid()), SubscriptionTestKit.PaidSettings());
        using var jpeg = new MemoryStream([0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0, 0, 0, 0]);
        var result = await handler.Handle(new UploadPaymentProofScreenshotRequest(jpeg, jpeg.Length), CancellationToken.None);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, result.StatusCode);
        Assert.Equal(ApiErrorCodes.PrivateStorageUnconfigured, result.ErrorCode);
    }

    [Fact]
    public async Task Purge_DeletesByPrefix_FreesQuota_RetriesFailures_AndRespectsTheHold()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        await using var db = new ApplicationDBContext(new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"purge-{Guid.NewGuid():N}").Options);
        var root = Path.Combine(Path.GetTempPath(), $"jadded-{Guid.NewGuid():N}");
        var local = new LocalFileStorage(Options.Create(new FileStorageOptions { LocalRoot = root }));
        foreach (var key in new[] { "listings/aa/1.jpg", "listings/aa/2.jpg", "listings/bb/3.jpg", "avatars/held/4.jpg" })
        {
            await local.SaveAsync(key, new MemoryStream([1]), "image/jpeg");
        }

        db.ListingPhotos.Add(new ListingPhoto { Id = Guid.NewGuid(), StorageKey = "listings/aa/1.jpg", SizeBytes = 100, IsDeleted = true });
        db.ListingPhotos.Add(new ListingPhoto { Id = Guid.NewGuid(), StorageKey = "listings/bb/3.jpg", SizeBytes = 100 });
        db.PendingFileDeletions.AddRange(
            new PendingFileDeletion { Id = Guid.NewGuid(), StorageKey = "listings/aa/", IsPrefix = true, NotBefore = now },
            new PendingFileDeletion { Id = Guid.NewGuid(), StorageKey = "avatars/held/", IsPrefix = true, NotBefore = now.AddDays(30) });
        await db.SaveChangesAsync();

        var failing = new FailingStorage(local);
        Assert.Equal(new FilePurgeResult(0, 1), await new FilePurgeProcessor(db, failing, clock).RunAsync(CancellationToken.None));
        var row = await db.PendingFileDeletions.SingleAsync(x => x.StorageKey == "listings/aa/");
        Assert.Equal((1, "Storage is unavailable."), (row.Attempts, row.LastError));

        Assert.Equal(new FilePurgeResult(1, 0), await new FilePurgeProcessor(db, local, clock).RunAsync(CancellationToken.None));

        Assert.Empty(await local.ListKeysAsync("listings/aa/"));
        Assert.Single(await local.ListKeysAsync("listings/bb/"));
        Assert.Single(await local.ListKeysAsync("avatars/held/"));
        Assert.Equal("avatars/held/", (await db.PendingFileDeletions.SingleAsync()).StorageKey);
        var sizes = await db.ListingPhotos.IgnoreQueryFilters().OrderBy(p => p.StorageKey).Select(p => p.SizeBytes).ToListAsync();
        Assert.Equal([0L, 100L], sizes);
        Directory.Delete(root, recursive: true);
    }

    [Fact]
    public async Task ProofRoute_IsForTheOwnerOrAnAdminOnly()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();
        var (ownerToken, ownerId) = await SignUpAsync(client, factory, "owner@jadded.eg", "01011111111");
        var (otherToken, _) = await SignUpAsync(client, factory, "other@jadded.eg", "01022222222");
        var login = await client.PostAsJsonAsync("/api/auth/login", new { email = "admin@jadded.eg", password = "Admin@123456" });
        var adminToken = (await login.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data").GetProperty("accessToken").GetString()!;

        var storage = factory.Services.GetRequiredService<IFileStorage>();
        var fileName = $"{Guid.NewGuid():N}.png";
        var key = PaymentProofStorage.KeyFor(ownerId, fileName);
        await storage.SaveAsync(key, new MemoryStream([1, 2, 3]), "image/png");
        var url = PaymentProofStorage.ApiUrl(ownerId, fileName);

        try
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(url)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await GetAsync(client, url, otherToken)).StatusCode);
            foreach (var token in new[] { ownerToken, adminToken })
            {
                using var ok = await GetAsync(client, url, token);
                Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
                Assert.Equal("private, no-store", ok.Headers.CacheControl!.ToString().Replace("no-store, private", "private, no-store", StringComparison.Ordinal));
            }

            var missing = PaymentProofStorage.ApiUrl(ownerId, $"{Guid.NewGuid():N}.png");
            Assert.Equal(HttpStatusCode.NotFound, (await GetAsync(client, missing, ownerToken)).StatusCode);
        }
        finally
        {
            await storage.DeleteAsync(key);
        }
    }

    private static async Task<HttpResponseMessage> GetAsync(HttpClient client, string url, string token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await client.SendAsync(request);
    }

    private static async Task<(string Token, Guid UserId)> SignUpAsync(
        HttpClient client, AuthEndToEndHttpTests.InMemoryAuthApiFactory factory, string email, string phone)
    {
        await client.PostAsJsonAsync("/api/auth/register", new { fullName = "Proof User", acceptedTermsVersion = "2026-12-25", email, password = "StrongPass123!", phoneNumber = phone });
        var verified = await client.PostAsJsonAsync("/api/auth/email-otp/verify", new { email, code = factory.EmailSender.CodesByEmail[email] });
        var data = (await verified.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data");
        return (data.GetProperty("accessToken").GetString()!, data.GetProperty("user").GetProperty("id").GetGuid());
    }

    private static R2FileStorage R2(IAmazonS3 client, string privateBucket) =>
        new(
            Options.Create(new FileStorageOptions
            {
                R2 = new R2StorageOptions { AccountId = "a", Bucket = "public", AccessKeyId = "k", SecretAccessKey = "s", PrivateBucket = privateBucket },
            }),
            TimeProvider.System,
            client);

    private sealed class FailingStorage(IFileStorage inner) : IFileStorage
    {
        public Task<string> SaveAsync(string key, Stream content, string contentType, CancellationToken cancellationToken = default) =>
            inner.SaveAsync(key, content, contentType, cancellationToken);

        public Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken = default) => inner.OpenReadAsync(key, cancellationToken);

        public Task DeleteAsync(string key, CancellationToken cancellationToken = default) => throw new IOException("Storage is unavailable.");

        public Task<IReadOnlyList<string>> ListKeysAsync(string prefix, CancellationToken cancellationToken = default) =>
            inner.ListKeysAsync(prefix, cancellationToken);

        public UploadTicket? CreatePresignedUpload(string key, string contentType, TimeSpan lifetime) => null;
        public string? CreatePresignedDownload(string key, TimeSpan lifetime) => null;
        public string? GetPublicUrl(string key) => null;
    }
}

/// <summary>An in-memory S3: only the calls the bucket router makes.</summary>
public class FakeS3 : DispatchProxy
{
    public Dictionary<string, Dictionary<string, byte[]>> Buckets { get; } = new(StringComparer.Ordinal);
    public bool TruncateWrites { get; set; }
    public Dictionary<string, string?> CacheControls { get; } = new(StringComparer.Ordinal);

    public static IAmazonS3 Create(out FakeS3 fake)
    {
        var proxy = Create<IAmazonS3, FakeS3>();
        fake = (FakeS3)(object)proxy;
        return proxy;
    }

    private Dictionary<string, byte[]> Bucket(string name) =>
        Buckets.TryGetValue(name, out var bucket) ? bucket : Buckets[name] = new(StringComparer.Ordinal);

    private byte[] Find(string bucket, string key) =>
        Bucket(bucket).TryGetValue(key, out var bytes)
            ? bytes
            : throw new AmazonS3Exception("missing") { StatusCode = HttpStatusCode.NotFound };

    protected override object? Invoke(MethodInfo? targetMethod, object?[]? args)
    {
        ArgumentNullException.ThrowIfNull(targetMethod);
        switch (targetMethod.Name)
        {
            case nameof(IAmazonS3.PutObjectAsync):
                var put = (PutObjectRequest)args![0]!;
                CacheControls[put.Key] = put.Headers.CacheControl;
                using (var copy = new MemoryStream())
                {
                    put.InputStream.CopyTo(copy);
                    Bucket(put.BucketName)[put.Key] = TruncateWrites ? copy.ToArray()[1..] : copy.ToArray();
                }

                return Task.FromResult(new PutObjectResponse());
            case nameof(IAmazonS3.GetObjectAsync):
                var response = new GetObjectResponse { ResponseStream = new MemoryStream(Find((string)args![0]!, (string)args[1]!)) };
                response.Headers.ContentType = "image/png";
                return Task.FromResult(response);
            case nameof(IAmazonS3.GetObjectMetadataAsync):
                var metadata = new GetObjectMetadataResponse
                {
                    ContentLength = Find((string)args![0]!, (string)args[1]!).Length,
                };
                return Task.FromResult(metadata);
            case nameof(IAmazonS3.DeleteObjectAsync):
                Bucket((string)args![0]!).Remove((string)args[1]!);
                return Task.FromResult(new DeleteObjectResponse());
            case nameof(IAmazonS3.ListObjectsV2Async):
                var list = (ListObjectsV2Request)args![0]!;
                return Task.FromResult(new ListObjectsV2Response
                {
                    S3Objects = [.. Bucket(list.BucketName).Keys
                        .Where(k => k.StartsWith(list.Prefix, StringComparison.Ordinal))
                        .Select(k => new S3Object { Key = k })],
                });
            case nameof(IDisposable.Dispose):
                return null;
            default:
                throw new NotSupportedException(targetMethod.Name);
        }
    }
}
