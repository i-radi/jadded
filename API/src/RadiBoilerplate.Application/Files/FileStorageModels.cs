using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.Application.Files;

public sealed class FileStorageOptions
{
    public const string SectionName = "FileStorage";

    /// <summary>Supported values: <c>local</c>, <c>r2</c> (Cloudflare R2 primary), or <c>s3</c> (AWS S3 standby).</summary>
    public string Provider { get; set; } = "local";

    public string LocalRoot { get; set; } = "uploads";
    public string PublicBaseUrl { get; set; } = string.Empty;
    public long MaxUploadBytes { get; set; } = 104_857_600;

    public R2StorageOptions R2 { get; set; } = new();
    public S3StorageOptions S3 { get; set; } = new();
}

public sealed class R2StorageOptions
{
    public string AccountId { get; set; } = string.Empty;
    public string Bucket { get; set; } = string.Empty;
    public string AccessKeyId { get; set; } = string.Empty;
    public string SecretAccessKey { get; set; } = string.Empty;
}

public sealed class S3StorageOptions
{
    public string Bucket { get; set; } = string.Empty;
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
