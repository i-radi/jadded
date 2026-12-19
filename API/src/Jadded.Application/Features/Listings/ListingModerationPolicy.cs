using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Categories;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.Listings;

public sealed record ModerationDecision(string Status, bool AutoApproved, string Reason);

public static class ListingModerationPolicy
{
    public static ModerationDecision Evaluate(
        Category category,
        decimal priceEgp,
        bool isVerifiedMerchant,
        bool isEstablishedSeller)
    {
        ArgumentNullException.ThrowIfNull(category);

        if (category.ForceAdminReview)
        {
            return new ModerationDecision(ListingStatuses.PendingReview, false, "category_force_review");
        }

        if (!isVerifiedMerchant && !isEstablishedSeller)
        {
            return new ModerationDecision(ListingStatuses.PendingReview, false, "first_listing");
        }

        if (category.AutoApproveMaxPriceEgp <= 0 || priceEgp > category.AutoApproveMaxPriceEgp)
        {
            return new ModerationDecision(ListingStatuses.PendingReview, false, "price_above_auto_approve_cap");
        }

        return new ModerationDecision(ListingStatuses.Approved, true, "auto_approved");
    }

    public static Task<bool> IsEstablishedSellerAsync(
        IApplicationDBContext db,
        Guid sellerId,
        Guid? excludeListingId,
        CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(db);

        return db.Listings
            .AsNoTracking()
            .AnyAsync(
                l => l.SellerId == sellerId
                     && (excludeListingId == null || l.Id != excludeListingId.Value)
                     && l.ApprovedAt != null
                     && l.Status != ListingStatuses.Rejected
                     && l.Status != ListingStatuses.SuspendedByReports,
                ct);
    }
}
