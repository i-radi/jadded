using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Files;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Listings;

public sealed class UploadListingMediaHandler(
    IFileStorage fileStorage,
    ICurrentUser currentUser,
    IApplicationDBContext db,
    IOptions<FileStorageOptions> storageOptions)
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
                .SumAsync(p => (long?)p.SizeBytes, cancellationToken) ?? 0L;

            if (usedBytes + incomingBytes > maxTotalBytes)
            {
                return ServiceUnavailable<UploadListingMediaResponse>(
                    "Media storage capacity limit reached. Uploads are temporarily paused.",
                    ApiErrorCodes.StorageQuotaExceeded);
            }
        }

        var ownerKey = currentUser.Id.ToString("N");
        var uploaded = new List<UploadedListingMediaItemDto>(files.Count);

        foreach (var file in files)
        {
            Stream uploadStream = file.Content;
            MemoryStream? buffered = null;

            try
            {
                if (!uploadStream.CanSeek)
                {
                    buffered = new MemoryStream();
                    await uploadStream.CopyToAsync(buffered, cancellationToken);
                    buffered.Position = 0;
                    uploadStream = buffered;
                }
                else
                {
                    uploadStream.Position = 0;
                }

                var header = new byte[12];
                var bytesRead = await ReadHeaderBytesAsync(uploadStream, header, cancellationToken);
                uploadStream.Position = 0;

                var detected = DetectImageType(header.AsSpan(0, bytesRead));
                if (detected is null)
                {
                    return UnprocessableEntity<UploadListingMediaResponse>(
                        "Only JPEG, PNG, and WebP images are supported.",
                        ApiErrorCodes.InvalidFileType);
                }

                var (contentType, extension) = detected.Value;
                var fileName = $"{Guid.NewGuid():N}.{extension}";
                var storageKey = $"listings/{ownerKey}/{fileName}";

                await fileStorage.SaveAsync(storageKey, uploadStream, contentType, cancellationToken);

                var url = fileStorage.GetPublicUrl(storageKey)
                          ?? $"/api/listings/media/{ownerKey}/{fileName}";

                uploaded.Add(new UploadedListingMediaItemDto(
                    storageKey,
                    url,
                    contentType,
                    file.Length));
            }
            finally
            {
                if (buffered is not null)
                {
                    await buffered.DisposeAsync();
                }
            }
        }

        return Created(new UploadListingMediaResponse(uploaded));
    }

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
