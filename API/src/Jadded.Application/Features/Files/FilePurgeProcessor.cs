using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Files;

namespace Jadded.Application.Features.Files;

public static class PendingFileDeletions
{
    /// <summary>Queues a key or prefix; an entry that is already queued keeps the later date.</summary>
    public static async Task QueueAsync(
        IApplicationDBContext db,
        string storageKey,
        bool isPrefix,
        DateTime notBefore,
        DateTime now,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentException.ThrowIfNullOrWhiteSpace(storageKey);

        var existing = await db.PendingFileDeletions
            .FirstOrDefaultAsync(x => x.StorageKey == storageKey, cancellationToken);
        if (existing is not null)
        {
            existing.NotBefore = existing.NotBefore > notBefore ? existing.NotBefore : notBefore;
            return;
        }

        db.PendingFileDeletions.Add(new PendingFileDeletion
        {
            Id = Guid.NewGuid(),
            StorageKey = storageKey,
            IsPrefix = isPrefix,
            NotBefore = notBefore,
            CreatedAt = now,
        });
    }
}

public sealed record FilePurgeResult(int Purged, int Failed);

public sealed class FilePurgeProcessor(IApplicationDBContext db, IFileStorage storage, TimeProvider timeProvider)
{
    public const int BatchSize = 200;
    private const int MaxErrorLength = 500;

    public async Task<FilePurgeResult> RunAsync(CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;

        // Rows that keep failing sort last, so they cannot starve the rest.
        var due = await db.PendingFileDeletions
            .Where(x => x.NotBefore <= now)
            .OrderBy(x => x.Attempts)
            .ThenBy(x => x.CreatedAt)
            .Take(BatchSize)
            .ToListAsync(cancellationToken);

        var purged = 0;
        var failed = 0;
        foreach (var entry in due)
        {
            cancellationToken.ThrowIfCancellationRequested();
            try
            {
                if (entry.IsPrefix)
                {
                    foreach (var key in await storage.ListKeysAsync(entry.StorageKey, cancellationToken))
                    {
                        await storage.DeleteAsync(key, cancellationToken);
                    }
                }
                else
                {
                    await storage.DeleteAsync(entry.StorageKey, cancellationToken);
                    if (ListingThumbnails.IsUploadKey(entry.StorageKey))
                    {
                        await storage.DeleteAsync(ListingThumbnails.KeyFor(entry.StorageKey), cancellationToken);
                    }
                }

                await ReleaseQuotaAsync(entry, cancellationToken);
                db.PendingFileDeletions.Remove(entry);
                purged++;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                entry.Attempts++;
                entry.LastError = ex.Message.Length > MaxErrorLength ? ex.Message[..MaxErrorLength] : ex.Message;
                failed++;
            }

            await db.SaveChangesAsync(cancellationToken);
        }

        return new FilePurgeResult(purged, failed);
    }

    /// <summary>The storage quota also counts soft-deleted photos, so their size is cleared once the object is gone.</summary>
    private async Task ReleaseQuotaAsync(PendingFileDeletion entry, CancellationToken cancellationToken)
    {
        var photos = db.ListingPhotos.IgnoreQueryFilters().Where(p => p.SizeBytes > 0 || p.ThumbnailSizeBytes > 0);
        var key = entry.StorageKey;
        photos = entry.IsPrefix
            ? photos.Where(p => p.StorageKey.StartsWith(key))
            : photos.Where(p => p.StorageKey == key);

        foreach (var photo in await photos.ToListAsync(cancellationToken))
        {
            photo.SizeBytes = 0;
            photo.ThumbnailSizeBytes = 0;
        }

        var videos = db.ListingVideos.IgnoreQueryFilters().Where(v => v.SizeBytes > 0);
        videos = entry.IsPrefix
            ? videos.Where(v => v.StorageKey.StartsWith(key))
            : videos.Where(v => v.StorageKey == key);

        foreach (var video in await videos.ToListAsync(cancellationToken))
        {
            video.SizeBytes = 0;
        }
    }
}
