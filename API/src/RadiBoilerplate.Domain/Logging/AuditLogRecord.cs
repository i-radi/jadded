using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Domain.Logging;

/// <summary>
/// Append-only audit log entry (<c>public.audit_log</c>): who did what, to what, and when.
/// </summary>
public sealed class AuditLogRecord : BaseSoftDeleteAuditableEntity, IAppendOnlyEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ActorId { get; set; }
    public string Action { get; set; } = string.Empty;
    public string? Target { get; set; }
    public string? Details { get; set; }
    public string? OldValue { get; set; }
    public string? NewValue { get; set; }
    public string? Reason { get; set; }
}
