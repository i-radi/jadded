using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Domain.Workflows;

/// <summary>
/// Persistent PostgreSQL storage for generic workflow resources (replaces ephemeral in-memory stores).
/// </summary>
public sealed class WorkflowResourceRecord : BaseSoftDeleteAuditableEntity
{
    public Guid Id { get; set; }
    public string ResourceTable { get; set; } = string.Empty;
    public Guid OwnerId { get; set; }
    public Guid? ScopeId { get; set; }
    public string PayloadJson { get; set; } = "{}";
}
