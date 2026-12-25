using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Files;

public sealed class FileStorageOptions
{
    public const string SectionName = "FileStorage";

    /// <summary>Supported values: <c>local</c>, <c>r2</c> (Cloudflare R2 primary), or <c>s3</c> (AWS S3 standby).</summary>
    public string Provider { get; set; } = "local";

    public string LocalRoot { get; set; } = "uploads";
    public string PublicBaseUrl { get; set; } = string.Empty;
    public long MaxUploadBytes { get; set; } = 104_857_600;
    /// <summary>Hard total media storage cap in bytes (default 9 GB decimal, leaving 1 GB buffer under Cloudflare R2's 10 GB free tier). Set to 0 or negative to disable.</summary>
    public long MaxTotalStorageBytes { get; set; } = 9_000_000_000;

    /// <summary>Headroom videos may not use, so photos can always be uploaded (STORY-038).</summary>
    public long VideoReserveBytes { get; set; } = 2_000_000_000;

    public R2StorageOptions R2 { get; set; } = new();
    public S3StorageOptions S3 { get; set; } = new();
}

public sealed class R2StorageOptions
{
    public string AccountId { get; set; } = string.Empty;
    public string Bucket { get; set; } = string.Empty;
    /// <summary>Bucket with no public access, for payment proofs and other private files.</summary>
    public string PrivateBucket { get; set; } = string.Empty;
    public string AccessKeyId { get; set; } = string.Empty;
    public string SecretAccessKey { get; set; } = string.Empty;
}

public sealed class S3StorageOptions
{
    public string Bucket { get; set; } = string.Empty;
    /// <summary>Bucket with no public access, for payment proofs and other private files.</summary>
    public string PrivateBucket { get; set; } = string.Empty;
    public string Region { get; set; } = string.Empty;
    public string AccessKeyId { get; set; } = string.Empty;
    public string SecretAccessKey { get; set; } = string.Empty;
    public bool TagPendingUploads { get; set; }
}

public sealed record UploadTicket(
    string Url,
    string Method,
    IReadOnlyDictionary<string, string> Headers,
    string Key,
    DateTime ExpiresAt);

public interface IPendingUploads
{
    bool IsTracking { get; }
    Task ConfirmAsync(string key, CancellationToken ct = default);
}

/// <summary>
/// Keys under these prefixes are private: they live in the private bucket, have no public URL and are
/// only served by authenticated API routes. New sensitive file kinds (KYC) must be added here.
/// </summary>
public static class PrivateFileKeys
{
    public const string PaymentProofs = "payment-proofs/";

    public const string Videos = "videos/";

    public static bool IsPrivate(string key)
    {
        ArgumentNullException.ThrowIfNull(key);
        var clean = key.TrimStart('/');
        return clean.StartsWith(PaymentProofs, StringComparison.OrdinalIgnoreCase)
               || clean.StartsWith(Videos, StringComparison.OrdinalIgnoreCase);
    }
}

public sealed class PrivateStorageUnconfiguredException()
    : InvalidOperationException("Private file storage is not configured (FileStorage:R2:PrivateBucket or FileStorage:S3:PrivateBucket).");

public sealed record PrivateFileMoveResult(int Moved, int Failed);

/// <summary>Moves private files that are still in the public bucket into the private one.</summary>
public interface IPrivateFileMover
{
    Task<PrivateFileMoveResult> MoveToPrivateAsync(CancellationToken cancellationToken = default);
}
