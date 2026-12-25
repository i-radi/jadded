using Jadded.Domain.Commons;

namespace Jadded.Domain.Listings;

public sealed class Listing : BaseSoftDeleteAuditableEntity<Guid>
{
    public Guid SellerId { get; set; }
    public Guid CategoryId { get; set; }
    public Guid GovernorateId { get; set; }
    public Guid DistrictId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal PriceEgp { get; set; }
    public bool IsNegotiable { get; set; }
    public string Condition { get; set; } = ListingConditions.UsedGood;
    public string? DefectDescription { get; set; }
    public bool HasDelivery { get; set; }
    public bool IsFeatured { get; set; }
    public DateTime? FeaturedUntil { get; set; }
    public int ViewCount { get; set; }
    public int PhoneClickCount { get; set; }
    public int WhatsAppClickCount { get; set; }
    public string AttributesJson { get; set; } = "{}";
    public string Status { get; set; } = ListingStatuses.PendingReview;
    public string? ModerationNote { get; set; }
    public DateTime? ApprovedAt { get; set; }

    /// <summary>When the listing first became Approved; set once and never cleared.</summary>
    public DateTime? FirstPublishedAt { get; set; }

    /// <summary>Normalised text the feed searches; written only by database triggers.</summary>
    public string SearchText { get; private set; } = string.Empty;
    public DateTime? ExpiresAt { get; set; }
    public DateTime? SoldAt { get; set; }

    /// <summary>One of <see cref="ListingRejectionSources"/> while Rejected.</summary>
    public string? RejectionSource { get; set; }

    /// <summary>Stamped when the "expiring soon" reminder is sent; cleared when the expiry is extended.</summary>
    public DateTime? ExpiryReminderSentAt { get; set; }
    /// <summary>The status a listing had when a ban rejected it; used to restore it on unban.</summary>
    public string? StatusBeforeBan { get; set; }

    /// <summary>The moderation note a listing had when a ban overwrote it; restores a revision note on unban.</summary>
    public string? NoteBeforeBan { get; set; }

    /// <summary>Stamped each time the listing enters PendingReview; orders the moderation queue.</summary>
    public DateTime? ReviewEnteredAt { get; set; }
    public string? IdempotencyKey { get; set; }
    public ICollection<ListingPhoto> Photos { get; } = [];
}
