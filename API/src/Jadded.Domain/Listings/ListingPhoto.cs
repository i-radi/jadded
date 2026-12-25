using Jadded.Domain.Commons;

namespace Jadded.Domain.Listings;

public sealed class ListingPhoto : BaseSoftDeleteAuditableEntity<Guid>
{
    public Guid ListingId { get; set; }
    public string StorageKey { get; set; } = string.Empty;
    public string Url { get; set; } = string.Empty;
    public int SortOrder { get; set; }
    public bool IsCover { get; set; }
    public string ContentType { get; set; } = "image/jpeg";
    public long SizeBytes { get; set; }

    /// <summary>Null = not made yet; empty = the original cannot be turned into one.</summary>
    public string? ThumbnailStorageKey { get; set; }
    public string? ThumbnailUrl { get; set; }
    public long ThumbnailSizeBytes { get; set; }
}
