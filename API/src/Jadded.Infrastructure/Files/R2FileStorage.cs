using System.Net;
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
public sealed class R2FileStorage : IFileStorage, IPendingUploads, IDisposable
{
    private readonly AmazonS3Client _client;
    private readonly string _bucket;
    private readonly string _publicBaseUrl;
    private readonly TimeProvider _clock;

    public R2FileStorage(IOptions<FileStorageOptions> options, TimeProvider clock)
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

        _bucket = r2.Bucket;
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
        _client = new AmazonS3Client(credentials, config);
    }

    public bool IsTracking => false;

    public async Task<string> SaveAsync(string key, Stream content, string contentType, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(key);
        ArgumentNullException.ThrowIfNull(content);

        var cleanKey = CleanKey(key);
        var request = new PutObjectRequest
        {
            BucketName = _bucket,
            Key = cleanKey,
            InputStream = content,
            ContentType = contentType,
            DisablePayloadSigning = true,
            DisableDefaultChecksumValidation = true,
        };
        await _client.PutObjectAsync(request, cancellationToken);
        return cleanKey;
    }

    public async Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken = default)
    {
        try
        {
            var response = await _client.GetObjectAsync(_bucket, CleanKey(key), cancellationToken);
            return response.ResponseStream;
        }
        catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }
    }

    public async Task DeleteAsync(string key, CancellationToken cancellationToken = default)
    {
        await _client.DeleteObjectAsync(_bucket, CleanKey(key), cancellationToken);
    }

    public UploadTicket? CreatePresignedUpload(string key, string contentType, TimeSpan lifetime)
    {
        var cleanKey = CleanKey(key);
        var expires = _clock.GetUtcNow().Add(lifetime).UtcDateTime;
        var request = new GetPreSignedUrlRequest
        {
            BucketName = _bucket,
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
        var request = new GetPreSignedUrlRequest
        {
            BucketName = _bucket,
            Key = CleanKey(key),
            Verb = HttpVerb.GET,
            Expires = _clock.GetUtcNow().Add(lifetime).UtcDateTime,
        };
        return _client.GetPreSignedURL(request);
    }

    public string? GetPublicUrl(string key) =>
        string.IsNullOrWhiteSpace(_publicBaseUrl) ? null : $"{_publicBaseUrl}/{CleanKey(key)}";

    public Task ConfirmAsync(string key, CancellationToken ct = default) => Task.CompletedTask;

    public void Dispose() => _client.Dispose();

    private static string CleanKey(string key) => key.TrimStart('/');
}
