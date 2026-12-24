using Jadded.Domain.Commons;

namespace Jadded.Domain.Subscriptions;

/// <summary>One featured boost spent on a listing; counted per subscription cycle.</summary>
public sealed class ListingBoost : BaseSoftDeleteAuditableEntity<Guid>
{
    public Guid ListingId { get; set; }
    public Guid UserId { get; set; }
    public Guid SubscriptionId { get; set; }
    public DateTime StartsAt { get; set; }
    public DateTime EndsAt { get; set; }
}
