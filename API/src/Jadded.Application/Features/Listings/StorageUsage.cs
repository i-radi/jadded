using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Listings;

internal static class StorageUsage
{
    /// <summary>
    /// Bytes held by photos, thumbnails and videos. A superseded photo row shares its file with a current
    /// one and is left out; a video row has its own file and counts until the file is gone.
    /// </summary>
    public static async Task<long> BytesAsync(IApplicationDBContext db, CancellationToken ct)
    {
        var photos = await db.ListingPhotos.AsNoTracking()
            .SumAsync(p => (long?)(p.SizeBytes + p.ThumbnailSizeBytes), ct) ?? 0L;
        var videos = await db.ListingVideos.IgnoreQueryFilters().AsNoTracking()
            .SumAsync(v => (long?)v.SizeBytes, ct) ?? 0L;
        return photos + videos;
    }
}
