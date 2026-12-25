using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Auth;
using Jadded.Application.Features.Files;
using Jadded.Domain.Categories;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.Listings;

/// <summary>The rules that tie a video to a listing (STORY-038).</summary>
internal static class ListingVideos
{
    public const string Prefix = "videos";
    public const string ReviewReason = "has_video";

    public static Task<ListingVideo?> CurrentAsync(IApplicationDBContext db, Guid listingId, CancellationToken ct) =>
        db.ListingVideos.FirstOrDefaultAsync(v => v.ListingId == listingId && v.RemovedAt == null, ct);

    /// <summary>
    /// Checks a video a seller wants on a listing: their own upload, not used elsewhere, in a category that
    /// takes videos. A video that stays on a listing whose category does not change is always accepted.
    /// </summary>
    public static async Task<(ListingVideo? Video, Response<T>? Error)> ChooseAsync<T>(
        IApplicationDBContext db,
        ResponseHandler response,
        Guid sellerId,
        Guid? listingId,
        Guid? videoId,
        ListingVideo? current,
        Category category,
        bool categoryChanged,
        CancellationToken ct)
    {
        var chosen = current;
        if (videoId is null)
        {
            chosen = null;
        }
        else if (videoId != current?.Id)
        {
            chosen = await db.ListingVideos.FirstOrDefaultAsync(
                v => v.Id == videoId && v.OwnerId == sellerId && v.RemovedAt == null
                     && (v.ListingId == null || v.ListingId == listingId),
                ct);
            if (chosen is null)
            {
                return (null, response.UnprocessableEntity<T>(
                    "The video is no longer available. Upload it again.",
                    ApiErrorCodes.VideoNotFound));
            }
        }

        if (chosen is not null && (chosen.Id != current?.Id || categoryChanged) && !category.AllowsVideo)
        {
            return (null, response.Conflict<T>(
                "This category does not take videos.",
                ApiErrorCodes.VideoNotAllowedForCategory));
        }

        return (chosen, null);
    }

    /// <summary>Takes a video off its listing and queues the file.</summary>
    public static async Task RemoveAsync(
        IApplicationDBContext db,
        ListingVideo video,
        string? reason,
        DateTime now,
        CancellationToken ct)
    {
        video.RemovedAt = now;
        video.RemovedReason = reason;
        video.UpdatedAt = now;
        await PendingFileDeletions.QueueAsync(
            db, video.StorageKey, isPrefix: false, await DeleteNotBeforeAsync(db, video.ListingId, now, ct), now, ct);
    }

    /// <summary>A reported listing's files are evidence until the report can be handled.</summary>
    public static async Task<DateTime> DeleteNotBeforeAsync(
        IApplicationDBContext db,
        Guid? listingId,
        DateTime now,
        CancellationToken ct)
    {
        var reported = listingId is { } id
            && await db.ListingReports.AnyAsync(r => r.ListingId == id && r.Status == ListingReportStatuses.Open, ct);
        return reported ? now.Add(AccountDeletionService.EvidenceHold) : now;
    }

    /// <summary>
    /// Saves a change of video. The old one is written out first, so there are never two current videos.
    /// </summary>
    public static async Task ApplyAsync(
        IApplicationDBContext db,
        Guid listingId,
        ListingVideo? current,
        ListingVideo? chosen,
        DateTime now,
        CancellationToken ct)
    {
        if (current?.Id == chosen?.Id)
        {
            return;
        }

        if (current is not null)
        {
            await RemoveAsync(db, current, reason: null, now, ct);
            await db.SaveChangesAsync(ct);
        }

        if (chosen is null)
        {
            return;
        }

        // A new video closes the story of an earlier one an Admin removed.
        var explained = await db.ListingVideos
            .Where(v => v.ListingId == listingId && v.RemovedReason != null)
            .ToListAsync(ct);
        foreach (var old in explained)
        {
            old.RemovedReason = null;
        }

        chosen.ListingId = listingId;
        chosen.UpdatedAt = now;
    }

    /// <summary>Fills the video fields of the seller's and Admin's view of a listing.</summary>
    public static async Task<ListingDetailDto> DescribeAsync(
        IApplicationDBContext db,
        ListingDetailDto detail,
        CancellationToken ct)
    {
        // Purged rows still hold the reason the seller is shown.
        var latest = await db.ListingVideos.IgnoreQueryFilters().AsNoTracking()
            .Where(v => v.ListingId == detail.Id && (v.RemovedAt == null || v.RemovedReason != null))
            .OrderBy(v => v.RemovedAt == null && !v.IsDeleted ? 0 : 1)
            .ThenByDescending(v => v.RemovedAt)
            .FirstOrDefaultAsync(ct);

        if (latest is null)
        {
            return detail;
        }

        return latest.RemovedAt is null && !latest.IsDeleted
            ? detail with { HasVideo = true, VideoDurationSeconds = latest.DurationSeconds, VideoSizeBytes = latest.SizeBytes }
            : detail with { VideoRemovedReason = latest.RemovedReason };
    }
}
