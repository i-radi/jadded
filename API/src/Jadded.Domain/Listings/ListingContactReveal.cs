namespace Jadded.Domain.Listings;

/// <summary>
/// One successful seller-contact reveal (STORY-057), the source of the contact KPIs. Rows are only ever
/// added; account deletion clears <see cref="UserId"/>.
/// </summary>
public sealed class ListingContactReveal
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ListingId { get; set; }
    public Guid? UserId { get; set; }
    public string Channel { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}
