using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Listings;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.AdminAlerts;

public sealed record PendingItems(int Count, DateTime? OldestAt);

/// <summary>Work that has waited longer than the configured hours; the dashboard and the digest share it.</summary>
public sealed record PendingWork(PendingItems Listings, PendingItems Reports, PendingItems Proofs)
{
    public bool Any => Listings.Count + Reports.Count + Proofs.Count > 0;

    public static async Task<PendingWork> ReadAsync(
        IApplicationDBContext db,
        AlertSettingsDto settings,
        DateTime now,
        CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(settings);

        var listingCutoff = now.AddHours(-settings.PendingListingHours);
        var listings = db.Listings.AsNoTracking()
            .Where(l => l.Status == ListingStatuses.PendingReview && (l.ReviewEnteredAt ?? l.CreatedAt) < listingCutoff);

        // A listing counts once, however many reports it has: it is late when its oldest open one is.
        var reportCutoff = now.AddHours(-settings.PendingReportHours);
        var reports = db.ListingReports.AsNoTracking()
            .Where(r => r.Status == ListingReportStatuses.Open
                        && r.CreatedAt < reportCutoff
                        && db.Listings.Any(l => l.Id == r.ListingId));

        var proofCutoff = now.AddHours(-settings.PendingProofHours);
        var proofs = db.ManualPaymentProofs.AsNoTracking()
            .Where(p => p.Status == ManualPaymentProofStatuses.Pending && p.CreatedAt < proofCutoff);

        return new PendingWork(
            new PendingItems(
                await listings.CountAsync(ct),
                await listings.MinAsync(l => (DateTime?)(l.ReviewEnteredAt ?? l.CreatedAt), ct)),
            new PendingItems(
                await reports.Select(r => r.ListingId).Distinct().CountAsync(ct),
                await reports.MinAsync(r => (DateTime?)r.CreatedAt, ct)),
            new PendingItems(
                await proofs.CountAsync(ct),
                await proofs.MinAsync(p => (DateTime?)p.CreatedAt, ct)));
    }
}
