using Jadded.Domain.Commons;

namespace Jadded.Domain.Files;

/// <summary>A stored object (or key prefix) the <c>file-purge</c> job must delete.</summary>
public sealed class PendingFileDeletion : BaseEntity<Guid>, IEphemeralEntity
{
    public string StorageKey { get; set; } = string.Empty;
    public bool IsPrefix { get; set; }
    public DateTime NotBefore { get; set; }
    public int Attempts { get; set; }
    public string? LastError { get; set; }
    public DateTime CreatedAt { get; set; }
}
