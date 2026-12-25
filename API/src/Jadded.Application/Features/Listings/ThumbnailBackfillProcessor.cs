using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Files;

namespace Jadded.Application.Features.Listings;

/// <summary>Makes thumbnails for photos uploaded before STORY-059 (or whose upload step failed).</summary>
public sealed partial class ThumbnailBackfillProcessor(
    IApplicationDBContext db,
    IFileStorage fileStorage,
    IImageProcessor images,
    ILogger<ThumbnailBackfillProcessor> logger)
{
    public const int BatchSize = 50;

    /// <summary>The number of thumbnails attached.</summary>
    public async Task<int> RunAsync(CancellationToken cancellationToken)
    {
        var photos = await db.ListingPhotos
            .Where(p => p.ThumbnailStorageKey == null)
            .OrderBy(p => p.CreatedAt)
            .ThenBy(p => p.Id)
            .Take(BatchSize)
            .ToListAsync(cancellationToken);

        var made = 0;
        foreach (var photo in photos)
        {
            cancellationToken.ThrowIfCancellationRequested();
            try
            {
                var thumbnail = ListingThumbnails.IsUploadKey(photo.StorageKey)
                    ? await MakeAsync(photo.StorageKey, cancellationToken)
                    : null;
                if (thumbnail is null)
                {
                    // Never possible for this file: mark it so it does not block the queue.
                    photo.ThumbnailStorageKey = string.Empty;
                }
                else
                {
                    photo.ThumbnailStorageKey = thumbnail.Value.Key;
                    photo.ThumbnailUrl = ListingThumbnails.UrlFor(fileStorage, thumbnail.Value.Key);
                    photo.ThumbnailSizeBytes = thumbnail.Value.Size;
                    made++;
                }

                await db.SaveChangesAsync(cancellationToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogFailed(logger, ex, photo.Id);
            }
        }

        return made;
    }

    private async Task<(string Key, long Size)?> MakeAsync(string storageKey, CancellationToken cancellationToken)
    {
        var key = ListingThumbnails.KeyFor(storageKey);
        if (await ListingThumbnails.ReadAsync(fileStorage, key, cancellationToken) is { Length: > 0 } existing)
        {
            return (key, existing.Length);
        }

        var original = await ListingThumbnails.ReadAsync(fileStorage, storageKey, cancellationToken);
        if (original is null || await images.CreateThumbnailAsync(original, cancellationToken) is not { } thumbnail)
        {
            return null;
        }

        using var content = new MemoryStream(thumbnail);
        await fileStorage.SaveAsync(key, content, "image/jpeg", cancellationToken);
        return (key, thumbnail.Length);
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Could not make a thumbnail for photo {PhotoId}")]
    private static partial void LogFailed(ILogger logger, Exception exception, Guid photoId);
}
