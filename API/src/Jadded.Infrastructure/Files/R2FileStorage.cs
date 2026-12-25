using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Options;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Files;

namespace Jadded.Infrastructure.Files;

/// <summary>
/// Primary cloud object storage backed by Cloudflare R2 (S3-compatible API with $0 egress fees).
/// Activated when <c>FileStorage:Provider = "r2"</c>.
/// </summary>
public sealed class R2FileStorage : IFileStorage, IPendingUploads, IPrivateFileMover, IDisposable
{
    private readonly IAmazonS3 _client;
    private readonly BucketRouter _buckets;
    private readonly string _publicBaseUrl;
    private readonly TimeProvider _clock;

    public R2FileStorage(IOptions<FileStorageOptions> options, TimeProvider clock)
        : this(options, clock, null)
    {
    }

    internal R2FileStorage(IOptions<FileStorageOptions> options, TimeProvider clock, IAmazonS3? client)
    {
        ArgumentNullException.ThrowIfNull(options);
        ArgumentNullException.ThrowIfNull(clock);

        var r2 = options.Value.R2;
        if (string.IsNullOrWhiteSpace(r2.AccountId)
            || string.IsNullOrWhiteSpace(r2.Bucket)
            || string.IsNullOrWhiteSpace(r2.AccessKeyId)
            || string.IsNullOrWhiteSpace(r2.SecretAccessKey))
        {
            throw new InvalidOperationException(
                "FileStorage:R2 (AccountId, Bucket, AccessKeyId, SecretAccessKey) must be configured when FileStorage:Provider is 'r2'.");
        }

        _publicBaseUrl = options.Value.PublicBaseUrl.TrimEnd('/');
        _clock = clock;

        var config = new AmazonS3Config
        {
            ServiceURL = $"https://{r2.AccountId.Trim()}.r2.cloudflarestorage.com",
            ForcePathStyle = true,
            AuthenticationRegion = "auto",
            RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED,
            ResponseChecksumValidation = ResponseChecksumValidation.WHEN_REQUIRED,
        };
        var credentials = new BasicAWSCredentials(r2.AccessKeyId, r2.SecretAccessKey);
        _client = client ?? new AmazonS3Client(credentials, config);
        _buckets = new BucketRouter(_client, r2.Bucket, r2.PrivateBucket, unsignedPayload: true);
    }

    public bool IsTracking => false;

    public async Task<string> SaveAsync(string key, Stream content, string contentType, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(key);
        ArgumentNullException.ThrowIfNull(content);

        var cleanKey = CleanKey(key);
        await _buckets.PutAsync(cleanKey, content, contentType, cancellationToken);
        return cleanKey;
    }

    public Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken = default) =>
        _buckets.OpenReadAsync(CleanKey(key), cancellationToken);

    public Task DeleteAsync(string key, CancellationToken cancellationToken = default) =>
        _buckets.DeleteAsync(CleanKey(key), cancellationToken);

    public Task<IReadOnlyList<string>> ListKeysAsync(string prefix, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(prefix);
        var clean = CleanKey(prefix);
        ArgumentException.ThrowIfNullOrWhiteSpace(clean, nameof(prefix));
        return _buckets.ListKeysAsync(clean, cancellationToken);
    }

    public Task<PrivateFileMoveResult> MoveToPrivateAsync(CancellationToken cancellationToken = default) =>
        _buckets.MoveToPrivateAsync(cancellationToken);

    public UploadTicket? CreatePresignedUpload(string key, string contentType, TimeSpan lifetime)
    {
        var cleanKey = CleanKey(key);
        if (_buckets.WriteBucket(cleanKey) is not { } bucket)
        {
            return null;
        }

        var expires = _clock.GetUtcNow().Add(lifetime).UtcDateTime;
        var request = new GetPreSignedUrlRequest
        {
            BucketName = bucket,
            Key = cleanKey,
            Verb = HttpVerb.PUT,
            ContentType = contentType,
            Expires = expires,
        };
        request.Headers["x-amz-content-sha256"] = "UNSIGNED-PAYLOAD";

        var url = _client.GetPreSignedURL(request);
        return new UploadTicket(
            url,
            "PUT",
            new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) { ["Content-Type"] = contentType },
            cleanKey,
            expires);
    }

    public string? CreatePresignedDownload(string key, TimeSpan lifetime)
    {
        if (_buckets.WriteBucket(CleanKey(key)) is not { } bucket)
        {
            return null;
        }

        var request = new GetPreSignedUrlRequest
        {
            BucketName = bucket,
            Key = CleanKey(key),
            Verb = HttpVerb.GET,
            Expires = _clock.GetUtcNow().Add(lifetime).UtcDateTime,
        };
        return _client.GetPreSignedURL(request);
    }

    public string? GetPublicUrl(string key) =>
        string.IsNullOrWhiteSpace(_publicBaseUrl) || PrivateFileKeys.IsPrivate(key)
            ? null
            : $"{_publicBaseUrl}/{CleanKey(key)}";

    public Task ConfirmAsync(string key, CancellationToken ct = default) => Task.CompletedTask;

    public void Dispose() => _client.Dispose();

    private static string CleanKey(string key) => key.TrimStart('/');
}
