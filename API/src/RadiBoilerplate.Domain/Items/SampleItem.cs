using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Domain.Items;

/// <summary>
/// Reference domain entity demonstrating <see cref="BaseSoftDeleteAuditableEntity"/>,
/// explicit status constants matching PostgreSQL CHECK constraints, and clock-free domain methods.
/// </summary>
public sealed class SampleItem : BaseSoftDeleteAuditableEntity<Guid>
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string Status { get; set; } = SampleItemStatuses.Active;
    public Guid? OwnerId { get; set; }
}

public static class SampleItemStatuses
{
    public const string Active = "active";
    public const string Archived = "archived";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Active,
        Archived,
    };
}
