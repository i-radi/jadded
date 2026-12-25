using System.Net;
using Amazon.S3;
using Amazon.S3.Model;
using Jadded.Application.Files;

namespace Jadded.Infrastructure.Files;

/// <summary>
/// Routes object keys between the public and the private bucket of an S3-compatible provider.
/// Private files may still sit in the public bucket until <see cref="MoveToPrivateAsync"/> has run.
/// </summary>
internal sealed class BucketRouter(IAmazonS3 client, string publicBucket, string? privateBucket, bool unsignedPayload)
{
    private readonly string? _private = IsPrivateBucketUsable(publicBucket, privateBucket) ? privateBucket!.Trim() : null;

    /// <summary>A private bucket that is also the public one would publish every private file.</summary>
    public static bool IsPrivateBucketUsable(string publicBucket, string? privateBucket) =>
        !string.IsNullOrWhiteSpace(privateBucket)
        && !string.Equals(privateBucket.Trim(), publicBucket.Trim(), StringComparison.OrdinalIgnoreCase);

    public string? WriteBucket(string key) => PrivateFileKeys.IsPrivate(key) ? _private : publicBucket;

    private IEnumerable<string> ReadBuckets(string key)
    {
        if (PrivateFileKeys.IsPrivate(key) && _private is not null)
        {
            yield return _private;
        }

        yield return publicBucket;
    }

    public async Task PutAsync(string key, Stream content, string contentType, CancellationToken ct)
    {
        var bucket = WriteBucket(key) ?? throw new PrivateStorageUnconfiguredException();
        await PutIntoAsync(bucket, key, content, contentType, ct);
    }

    public async Task<Stream?> OpenReadAsync(string key, CancellationToken ct)
    {
        foreach (var bucket in ReadBuckets(key))
        {
            try
            {
                var response = await client.GetObjectAsync(bucket, key, ct);
                return response.ResponseStream;
            }
            catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
            {
                // Try the next bucket.
            }
        }

        return null;
    }

    public async Task DeleteAsync(string key, CancellationToken ct)
    {
        foreach (var bucket in ReadBuckets(key))
        {
            await client.DeleteObjectAsync(bucket, key, ct);
        }
    }

    public async Task<IReadOnlyList<string>> ListKeysAsync(string prefix, CancellationToken ct)
    {
        var keys = new HashSet<string>(StringComparer.Ordinal);
        foreach (var bucket in ReadBuckets(prefix))
        {
            keys.UnionWith(await ListBucketAsync(bucket, prefix, ct));
        }

        return [.. keys];
    }

    public async Task<PrivateFileMoveResult> MoveToPrivateAsync(CancellationToken ct)
    {
        if (_private is null)
        {
            return new PrivateFileMoveResult(0, 0);
        }

        var moved = 0;
        var failed = 0;
        foreach (var key in await ListBucketAsync(publicBucket, PrivateFileKeys.PaymentProofs, ct))
        {
            ct.ThrowIfCancellationRequested();
            try
            {
                using var copy = new MemoryStream();
                string contentType;
                using (var source = await client.GetObjectAsync(publicBucket, key, ct))
                {
                    contentType = source.Headers.ContentType;
                    await source.ResponseStream.CopyToAsync(copy, ct);
                }

                var length = copy.Length;
                copy.Position = 0;

                // The upload may close the stream, so the length is read first.
                await PutIntoAsync(_private, key, copy, contentType, ct);

                // The public copy is only removed once the private one is proven to be complete.
                var stored = await client.GetObjectMetadataAsync(_private, key, ct);
                if (stored.ContentLength != length)
                {
                    failed++;
                    continue;
                }

                await client.DeleteObjectAsync(publicBucket, key, ct);
                moved++;
            }
            catch (AmazonS3Exception)
            {
                failed++;
            }
            catch (IOException)
            {
                failed++;
            }
            catch (HttpRequestException)
            {
                failed++;
            }
        }

        return new PrivateFileMoveResult(moved, failed);
    }

    private async Task PutIntoAsync(string bucket, string key, Stream content, string contentType, CancellationToken ct)
    {
        var request = new PutObjectRequest
        {
            BucketName = bucket,
            Key = key,
            InputStream = content,
            ContentType = contentType,
        };

        // Public media keys are new on every upload, so browsers may keep them for good.
        if (key.StartsWith("listings/", StringComparison.Ordinal) || key.StartsWith("avatars/", StringComparison.Ordinal))
        {
            request.Headers.CacheControl = "public, max-age=31536000, immutable";
        }

        if (unsignedPayload)
        {
            // Cloudflare R2 does not support the streaming signature or default checksums.
            request.DisablePayloadSigning = true;
            request.DisableDefaultChecksumValidation = true;
        }

        await client.PutObjectAsync(request, ct);
    }

    private async Task<List<string>> ListBucketAsync(string bucket, string prefix, CancellationToken ct)
    {
        var keys = new List<string>();
        var request = new ListObjectsV2Request { BucketName = bucket, Prefix = prefix };
        while (true)
        {
            var response = await client.ListObjectsV2Async(request, ct);
            keys.AddRange((response.S3Objects ?? []).Select(x => x.Key));
            if (response.IsTruncated != true)
            {
                return keys;
            }

            request.ContinuationToken = response.NextContinuationToken;
        }
    }
}
