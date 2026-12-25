using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Auth;
using Jadded.Application.Features.Files;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.Listings;

/// <summary>
/// Queues the files of videos nobody can need again (STORY-038, R70): sold or expired for 7 days, deleted
/// or banned listings at once, taken-down and reported ones after 30 days as evidence, and uploads never
/// attached within a day.
/// </summary>
public sealed class VideoPurgeProcessor(IApplicationDBContext db, TimeProvider timeProvider)
{
    public const int BatchSize = 200;
    private static readonly TimeSpan UnattachedLifetime = TimeSpan.FromHours(24);
    private static readonly TimeSpan SoldOrExpiredLifetime = TimeSpan.FromDays(7);

    public async Task<int> RunAsync(CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var unattachedCutoff = now - UnattachedLifetime;
        var lapsedCutoff = now - SoldOrExpiredLifetime;
        var evidenceCutoff = now - AccountDeletionService.EvidenceHold;

        var unattached = await db.ListingVideos
            .Where(v => v.RemovedAt == null && v.ListingId == null && v.CreatedAt <= unattachedCutoff)
            .Take(BatchSize)
            .ToListAsync(cancellationToken);

        var listings = db.Listings.IgnoreQueryFilters();
        var reports = db.ListingReports.IgnoreQueryFilters();

        // IgnoreQueryFilters covers the whole query, so deleted videos are excluded by hand.
        var attached = await db.ListingVideos.IgnoreQueryFilters()
            .Where(v => !v.IsDeleted && v.RemovedAt == null && v.ListingId != null)
            .Where(v => listings.Any(l => l.Id == v.ListingId
                && ((l.Status == ListingStatuses.Sold && l.SoldAt <= lapsedCutoff && !l.IsDeleted)
                    || ((l.Status == ListingStatuses.Expired || l.Status == ListingStatuses.Approved)
                        && l.ExpiresAt <= lapsedCutoff && !l.IsDeleted)
                    || (l.Status == ListingStatuses.Rejected
                        && (l.RejectionSource == ListingRejectionSources.Takedown || l.RejectionSource == ListingRejectionSources.Reports)
                        && l.UpdatedAt <= evidenceCutoff)
                    || (((l.Status == ListingStatuses.Rejected && l.RejectionSource == ListingRejectionSources.Ban) || l.IsDeleted)
                        && (l.UpdatedAt <= evidenceCutoff
                            || !reports.Any(r => r.ListingId == l.Id && r.Status == ListingReportStatuses.Open))))))
            .Take(BatchSize)
            .ToListAsync(cancellationToken);

        foreach (var video in unattached.Concat(attached))
        {
            await PendingFileDeletions.QueueAsync(db, video.StorageKey, isPrefix: false, now, now, cancellationToken);
            video.SizeBytes = 0;
            video.IsDeleted = true;
            video.DeletedAt = now;
            video.UpdatedAt = now;
        }

        await db.SaveChangesAsync(cancellationToken);
        return unattached.Count + attached.Count;
    }
}
