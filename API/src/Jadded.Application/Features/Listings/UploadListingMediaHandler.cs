using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Files;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Listings;

public sealed partial class UploadListingMediaHandler(
    IFileStorage fileStorage,
    ICurrentUser currentUser,
    IApplicationDBContext db,
    IImageProcessor images,
    IOptions<FileStorageOptions> storageOptions,
    ILogger<UploadListingMediaHandler> logger)
    : ResponseHandler, IRequestHandler<UploadListingMediaRequest, Response<UploadListingMediaResponse>>
{
    public const int MaxFiles = 8;
    public const long MaxFileSizeBytes = 5 * 1024 * 1024;

    public async Task<Response<UploadListingMediaResponse>> Handle(
        UploadListingMediaRequest request,
        CancellationToken cancellationToken)
    {
        var files = request.Files ?? [];
        if (files.Count == 0 || files.Count > MaxFiles)
        {
            return UnprocessableEntity<UploadListingMediaResponse>(
                $"Between 1 and {MaxFiles} images are allowed per upload.",
                ApiErrorCodes.ListingMinPhotosRequired);
        }

        long incomingBytes = 0;
        foreach (var file in files)
        {
            if (file.Length <= 0 || file.Length > MaxFileSizeBytes)
            {
                return UnprocessableEntity<UploadListingMediaResponse>(
                    "Each image must be between 1 byte and 5 MB.",
                    ApiErrorCodes.FileTooLarge);
            }

            incomingBytes += file.Length;
        }

        var maxTotalBytes = storageOptions.Value.MaxTotalStorageBytes;
        if (maxTotalBytes > 0)
        {
            var usedBytes = await db.ListingPhotos
                .IgnoreQueryFilters()
                .AsNoTracking()
                .SumAsync(p => (long?)(p.SizeBytes + p.ThumbnailSizeBytes), cancellationToken) ?? 0L;

            if (usedBytes + incomingBytes > maxTotalBytes)
            {
                return ServiceUnavailable<UploadListingMediaResponse>(
                    "Media storage capacity limit reached. Uploads are temporarily paused.",
                    ApiErrorCodes.StorageQuotaExceeded);
            }
        }

        // Every file is checked and cleaned before the first one is stored.
        var ready = new List<(string ContentType, string Extension, ProcessedImage Image)>(files.Count);
        foreach (var file in files)
        {
            if (file.Content.CanSeek)
            {
                file.Content.Position = 0;
            }

            using var buffered = new MemoryStream();
            await file.Content.CopyToAsync(buffered, cancellationToken);
            var original = buffered.ToArray();

            if (DetectImageType(original) is not { } detected)
            {
                return UnprocessableEntity<UploadListingMediaResponse>(
                    "Only JPEG, PNG, and WebP images are supported.",
                    ApiErrorCodes.InvalidFileType);
            }

            var image = await images.SanitizeAsync(original, detected.ContentType, withThumbnail: true, cancellationToken);
            if (image.Status == ImageProcessStatus.DimensionsTooLarge)
            {
                return UnprocessableEntity<UploadListingMediaResponse>(
                    $"Images may be at most {IImageProcessor.MaxSide} pixels on a side.",
                    ApiErrorCodes.FileTooLarge);
            }

            if (image.Status != ImageProcessStatus.Ok)
            {
                return UnprocessableEntity<UploadListingMediaResponse>(
                    "The image could not be read.",
                    ApiErrorCodes.InvalidFileType);
            }

            ready.Add((detected.ContentType, detected.Extension, image));
        }

        var ownerKey = currentUser.Id.ToString("N");
        var uploaded = new List<UploadedListingMediaItemDto>(files.Count);

        foreach (var (contentType, extension, image) in ready)
        {
            var fileName = $"{Guid.NewGuid():N}.{extension}";
            var storageKey = $"listings/{ownerKey}/{fileName}";

            using (var content = new MemoryStream(image.Content))
            {
                await fileStorage.SaveAsync(storageKey, content, contentType, cancellationToken);
            }

            if (image.Thumbnail is not null)
            {
                await TrySaveThumbnailAsync(ListingThumbnails.KeyFor(storageKey), image.Thumbnail, cancellationToken);
            }

            var url = fileStorage.GetPublicUrl(storageKey)
                      ?? $"/api/listings/media/{ownerKey}/{fileName}";

            uploaded.Add(new UploadedListingMediaItemDto(storageKey, url, contentType, image.Content.Length));
        }

        return Created(new UploadListingMediaResponse(uploaded));
    }

    /// <summary>A missing thumbnail never fails the upload; the backfill job makes it later.</summary>
    private async Task TrySaveThumbnailAsync(string key, byte[] thumbnail, CancellationToken cancellationToken)
    {
        try
        {
            using var content = new MemoryStream(thumbnail);
            await fileStorage.SaveAsync(key, content, "image/jpeg", cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogThumbnailFailed(logger, ex, key);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Could not store thumbnail '{StorageKey}'")]
    private static partial void LogThumbnailFailed(ILogger logger, Exception exception, string storageKey);

    internal static async Task<int> ReadHeaderBytesAsync(Stream stream, byte[] buffer, CancellationToken ct)
    {
        var totalRead = 0;
        while (totalRead < buffer.Length)
        {
            var read = await stream.ReadAsync(buffer.AsMemory(totalRead, buffer.Length - totalRead), ct);
            if (read == 0)
            {
                break;
            }

            totalRead += read;
        }

        return totalRead;
    }

    internal static (string ContentType, string Extension)? DetectImageType(ReadOnlySpan<byte> bytes)
    {
        if (bytes.Length >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF)
        {
            return ("image/jpeg", "jpg");
        }

        if (bytes.Length >= 8
            && bytes[0] == 0x89
            && bytes[1] == 0x50
            && bytes[2] == 0x4E
            && bytes[3] == 0x47
            && bytes[4] == 0x0D
            && bytes[5] == 0x0A
            && bytes[6] == 0x1A
            && bytes[7] == 0x0A)
        {
            return ("image/png", "png");
        }

        if (bytes.Length >= 12
            && bytes[0] == (byte)'R'
            && bytes[1] == (byte)'I'
            && bytes[2] == (byte)'F'
            && bytes[3] == (byte)'F'
            && bytes[8] == (byte)'W'
            && bytes[9] == (byte)'E'
            && bytes[10] == (byte)'B'
            && bytes[11] == (byte)'P')
        {
            return ("image/webp", "webp");
        }

        return null;
    }
}
