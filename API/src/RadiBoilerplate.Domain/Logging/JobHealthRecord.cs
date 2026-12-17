using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Domain.Logging;

public sealed class JobHealthRecord : BaseEntity<Guid>, IAppendOnlyEntity
{
    public string Source { get; set; } = string.Empty;
    public bool IsHealthy { get; set; }
    public string? Detail { get; set; }
    public DateTime RecordedAt { get; set; }
}
