using Jadded.Domain.Commons;

namespace Jadded.Domain.Listings;

/// <summary>A working-proof video (STORY-038). It exists from upload, before any listing uses it.</summary>
public sealed class ListingVideo : BaseSoftDeleteAuditableEntity<Guid>
{
    public Guid OwnerId { get; set; }
    public Guid? ListingId { get; set; }
    public string StorageKey { get; set; } = string.Empty;
    public string ContentType { get; set; } = "video/mp4";

    /// <summary>Cleared once the stored object is deleted or queued by the purge job.</summary>
    public long SizeBytes { get; set; }
    public decimal DurationSeconds { get; set; }

    /// <summary>Set when the video stops being the listing's video: replaced, removed or rejected.</summary>
    public DateTime? RemovedAt { get; set; }

    /// <summary>The Admin's reason when only the video was removed; null otherwise.</summary>
    public string? RemovedReason { get; set; }
}
