using Jadded.Domain.Commons;

namespace Jadded.Domain.Listings;

/// <summary>The random salt of one UTC day, used to hash anonymous viewers.</summary>
public sealed class ViewSalt : IEphemeralEntity
{
    public DateOnly Day { get; set; }
    public byte[] Salt { get; set; } = [];
}

/// <summary>"This visitor's view of this listing was counted at this time." Kept for 24 hours.</summary>
public sealed class ListingViewMark : IEphemeralEntity
{
    public Guid ListingId { get; set; }
    public string ViewerHash { get; set; } = string.Empty;
    public DateTime ViewedAt { get; set; }
}
