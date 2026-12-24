using Amazon;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Options;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Files;

namespace Jadded.Infrastructure.Files;

/// <summary>
/// Optional AWS S3 storage provider (standby — keep unused by default in favor of Cloudflare R2).
/// Activated only when <c>FileStorage:Provider = "s3"</c>.
/// </summary>
public sealed class S3FileStorage : IFileStorage, IPendingUploads, IPrivateFileMover, IDisposable
{
    public const string UploadTagKey = "jadded-upload";
    public const string PendingTagValue = "pending";
    public const string ConfirmedTagValue = "confirmed";

    private readonly AmazonS3Client _client;
    private readonly BucketRouter _buckets;
    private readonly string _publicBaseUrl;
    private readonly TimeProvider _clock;
    private readonly bool _tagPendingUploads;

    public S3FileStorage(IOptions<FileStorageOptions> options, TimeProvider clock)
    {
        ArgumentNullException.ThrowIfNull(options);
        ArgumentNullException.ThrowIfNull(clock);

        var s3 = options.Value.S3;
        if (string.IsNullOrWhiteSpace(s3.Bucket) || string.IsNullOrWhiteSpace(s3.Region))
        {
            throw new InvalidOperationException("FileStorage:S3:Bucket and FileStorage:S3:Region are required when FileStorage:Provider is 's3'.");
        }

        _publicBaseUrl = options.Value.PublicBaseUrl.TrimEnd('/');
        _clock = clock;
        _tagPendingUploads = s3.TagPendingUploads;

        var region = RegionEndpoint.GetBySystemName(s3.Region);
        _client = !string.IsNullOrWhiteSpace(s3.AccessKeyId) && !string.IsNullOrWhiteSpace(s3.SecretAccessKey)
            ? new AmazonS3Client(new BasicAWSCredentials(s3.AccessKeyId, s3.SecretAccessKey), region)
            : new AmazonS3Client(region);
        _buckets = new BucketRouter(_client, s3.Bucket, s3.PrivateBucket, unsignedPayload: false);
    }

    public bool IsTracking => _tagPendingUploads;

    public async Task<string> SaveAsync(string key, Stream content, string contentType, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(key);
        ArgumentNullException.ThrowIfNull(content);

        var cleanKey = key.TrimStart('/');
        await _buckets.PutAsync(cleanKey, content, contentType, cancellationToken);
        return cleanKey;
    }

    public Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken = default) =>
        _buckets.OpenReadAsync(key.TrimStart('/'), cancellationToken);

    public Task DeleteAsync(string key, CancellationToken cancellationToken = default) =>
        _buckets.DeleteAsync(key.TrimStart('/'), cancellationToken);

    public Task<IReadOnlyList<string>> ListKeysAsync(string prefix, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(prefix);
        var clean = prefix.TrimStart('/');
        ArgumentException.ThrowIfNullOrWhiteSpace(clean, nameof(prefix));
        return _buckets.ListKeysAsync(clean, cancellationToken);
    }

    public Task<PrivateFileMoveResult> MoveToPrivateAsync(CancellationToken cancellationToken = default) =>
        _buckets.MoveToPrivateAsync(cancellationToken);

    public UploadTicket? CreatePresignedUpload(string key, string contentType, TimeSpan lifetime)
    {
        var cleanKey = key.TrimStart('/');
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
        if (_tagPendingUploads)
        {
            request.Headers["x-amz-tagging"] = $"{UploadTagKey}={PendingTagValue}";
        }

        var url = _client.GetPreSignedURL(request);
        var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["Content-Type"] = contentType,
        };
        if (_tagPendingUploads)
        {
            headers["x-amz-tagging"] = $"{UploadTagKey}={PendingTagValue}";
        }

        return new UploadTicket(url, "PUT", headers, cleanKey, expires);
    }

    public string? CreatePresignedDownload(string key, TimeSpan lifetime)
    {
        var cleanKey = key.TrimStart('/');
        return _buckets.WriteBucket(cleanKey) is { } bucket
            ? _client.GetPreSignedURL(new GetPreSignedUrlRequest
            {
                BucketName = bucket,
                Key = cleanKey,
                Verb = HttpVerb.GET,
                Expires = _clock.GetUtcNow().Add(lifetime).UtcDateTime,
            })
            : null;
    }

    public string? GetPublicUrl(string key) =>
        string.IsNullOrWhiteSpace(_publicBaseUrl) || PrivateFileKeys.IsPrivate(key)
            ? null
            : $"{_publicBaseUrl}/{key.TrimStart('/')}";

    public async Task ConfirmAsync(string key, CancellationToken ct = default)
    {
        if (!_tagPendingUploads || _buckets.WriteBucket(key.TrimStart('/')) is not { } bucket)
        {
            return;
        }

        await _client.PutObjectTaggingAsync(new PutObjectTaggingRequest
        {
            BucketName = bucket,
            Key = key.TrimStart('/'),
            Tagging = new Tagging { TagSet = [new Tag { Key = UploadTagKey, Value = ConfirmedTagValue }] },
        }, ct);
    }

    public void Dispose() => _client.Dispose();
}
