using Jadded.Domain.Commons;

namespace Jadded.Domain.Listings;

/// <summary>
/// A buyer's saved listing, keyed by (UserId, ListingId). Unfavoriting removes the row physically,
/// which is why it carries <see cref="IEphemeralEntity"/>: nothing historical is kept.
/// </summary>
public sealed class ListingFavorite : BaseSoftDeleteAuditableEntity, IEphemeralEntity
{
    public Guid UserId { get; set; }
    public Guid ListingId { get; set; }
}
