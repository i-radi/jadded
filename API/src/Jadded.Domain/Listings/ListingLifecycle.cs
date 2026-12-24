using System.Linq.Expressions;

namespace Jadded.Domain.Listings;

/// <summary>Why a listing is <see cref="ListingStatuses.Rejected"/>. Only <see cref="Moderation"/> can be resubmitted.</summary>
public static class ListingRejectionSources
{
    public const string Moderation = "moderation";
    public const string Takedown = "takedown";
    public const string Reports = "reports";
    public const string Ban = "ban";
}

/// <summary>Time-based rules for quota, renewal, reactivation and resubmission (STORY-048).</summary>
public static class ListingLifecycle
{
    public const int RenewWindowDays = 7;
    public const int ReactivateWindowDays = 7;
    public const int ExpiryReminderDays = 3;

    /// <summary>
    /// Listings that occupy one of the seller's slots. A listing suspended by reports keeps its slot, so that
    /// dismissing the reports cannot push the seller over the limit. A published listing past its expiry does
    /// not count, even before the expiry job has flipped its status.
    /// </summary>
    public static Expression<Func<Listing, bool>> OccupiesSlot(Guid sellerId, DateTime now) =>
        l => l.SellerId == sellerId
             && ListingStatuses.QuotaConsuming.Contains(l.Status)
             && ((l.Status != ListingStatuses.Approved && l.Status != ListingStatuses.SuspendedByReports)
                 || l.ExpiresAt == null
                 || l.ExpiresAt > now);

    public static bool IsPastExpiry(string status, DateTime? expiresAt, DateTime now) =>
        status == ListingStatuses.Approved && expiresAt != null && expiresAt <= now;

    public static bool CanRenew(string status, DateTime? expiresAt, DateTime now) =>
        status == ListingStatuses.Expired
        || (status == ListingStatuses.Approved && expiresAt != null && expiresAt <= now.AddDays(RenewWindowDays));

    public static bool CanReactivate(string status, DateTime? soldAt, DateTime now) =>
        status == ListingStatuses.Sold && soldAt != null && soldAt >= now.AddDays(-ReactivateWindowDays);

    public static bool CanResubmit(string status, string? rejectionSource) =>
        status == ListingStatuses.NeedsRevision
        || (status == ListingStatuses.Rejected && rejectionSource == ListingRejectionSources.Moderation);
}
