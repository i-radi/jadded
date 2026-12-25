namespace Jadded.Domain.Commons;

/// <summary>A slug a category or district no longer has, kept so its landing page redirects (STORY-059).</summary>
public sealed class SlugRedirect : IEphemeralEntity
{
    public const string Category = "category";
    public const string District = "district";

    public Guid Id { get; set; } = Guid.NewGuid();
    public string EntityType { get; set; } = string.Empty;
    public string OldSlug { get; set; } = string.Empty;
    public Guid EntityId { get; set; }
    public DateTime CreatedAt { get; set; }
}
