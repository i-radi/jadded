using System.Text.RegularExpressions;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.Listings;

/// <summary>Where a photo's thumbnail lives and how a photo row learns about it.</summary>
public static partial class ListingThumbnails
{
    public static bool IsUploadKey(string? storageKey) => storageKey is not null && UploadKey().IsMatch(storageKey);

    /// <summary><c>listings/{owner}/{guid}.png</c> becomes <c>listings/{owner}/{guid}_t.jpg</c>.</summary>
    public static string KeyFor(string storageKey)
    {
        ArgumentNullException.ThrowIfNull(storageKey);
        return storageKey[..storageKey.LastIndexOf('.')] + "_t.jpg";
    }

    public static string UrlFor(IFileStorage fileStorage, string thumbnailKey)
    {
        ArgumentNullException.ThrowIfNull(fileStorage);
        ArgumentNullException.ThrowIfNull(thumbnailKey);
        return fileStorage.GetPublicUrl(thumbnailKey) ?? $"/api/listings/media/{thumbnailKey["listings/".Length..]}";
    }

    /// <summary>
    /// Links each photo to the thumbnail made at upload, when it exists. Best effort: a photo left
    /// without one is picked up by the backfill job.
    /// </summary>
    public static async Task AttachAsync(
        IFileStorage fileStorage,
        IEnumerable<ListingPhoto> photos,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(fileStorage);
        ArgumentNullException.ThrowIfNull(photos);

        foreach (var photo in photos.Where(p => IsUploadKey(p.StorageKey)))
        {
            var key = KeyFor(photo.StorageKey);
            try
            {
                var bytes = await ReadAsync(fileStorage, key, cancellationToken);
                if (bytes is { Length: > 0 })
                {
                    photo.ThumbnailStorageKey = key;
                    photo.ThumbnailUrl = UrlFor(fileStorage, key);
                    photo.ThumbnailSizeBytes = bytes.Length;
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // Storage trouble must not fail the listing save.
            }
        }
    }

    internal static async Task<byte[]?> ReadAsync(IFileStorage fileStorage, string key, CancellationToken cancellationToken)
    {
        await using var stream = await fileStorage.OpenReadAsync(key, cancellationToken);
        if (stream is null)
        {
            return null;
        }

        using var buffer = new MemoryStream();
        await stream.CopyToAsync(buffer, cancellationToken);
        return buffer.ToArray();
    }

    [GeneratedRegex(@"^listings/[a-f0-9]{32}/[a-f0-9]{32}\.(jpg|png|webp)$", RegexOptions.CultureInvariant)]
    private static partial Regex UploadKey();
}
