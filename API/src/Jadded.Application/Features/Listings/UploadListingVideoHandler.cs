using System.Net;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Application.Files;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.Listings;

public sealed record UploadListingVideoRequest(Stream? Content, long Length) : IRequest<Response<UploadListingVideoResponse>>;

public sealed record UploadListingVideoResponse(Guid VideoId, decimal DurationSeconds, long SizeBytes);

public sealed class UploadListingVideoHandler(
    IFileStorage fileStorage,
    ICurrentUser currentUser,
    IApplicationDBContext db,
    IAppSettingsStore settings,
    IOptions<FileStorageOptions> storageOptions,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UploadListingVideoRequest, Response<UploadListingVideoResponse>>
{
    public const int MaxUnattached = 3;
    public const int MaxUploadsPerDay = 10;
    private const double DurationToleranceSeconds = 0.5;

    public async Task<Response<UploadListingVideoResponse>> Handle(
        UploadListingVideoRequest request,
        CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var ownerId = currentUser.Id;
        var dayAgo = now.AddHours(-24);

        // Removed and purged uploads count towards the daily limit too.
        var today = await db.ListingVideos.IgnoreQueryFilters()
            .CountAsync(v => v.OwnerId == ownerId && v.CreatedAt > dayAgo, cancellationToken);
        var unattached = await db.ListingVideos
            .CountAsync(v => v.OwnerId == ownerId && v.ListingId == null && v.RemovedAt == null, cancellationToken);
        if (today >= MaxUploadsPerDay || unattached >= MaxUnattached)
        {
            return TooManyRequests<UploadListingVideoResponse>(
                "Too many video uploads. Try again later.",
                ApiErrorCodes.VideoUploadLimit);
        }

        var limits = await LaunchSettings.ReadVideoLimitsAsync(settings, cancellationToken);
        if (request.Content is null || request.Length <= 0)
        {
            return Refuse(HttpStatusCode.UnsupportedMediaType, "A video file is required.", ApiErrorCodes.VideoTypeNotAllowed);
        }

        if (request.Length > limits.MaxMb * 1024L * 1024L)
        {
            return Refuse(
                HttpStatusCode.RequestEntityTooLarge,
                $"The video must be at most {limits.MaxMb} MB.",
                ApiErrorCodes.VideoTooLarge);
        }

        // A file on disk, so the video is never held in memory as a whole. It disappears when closed.
        await using var copy = new FileStream(
            Path.Combine(Path.GetTempPath(), $"jadded-video-{Guid.NewGuid():N}"),
            FileMode.CreateNew,
            FileAccess.ReadWrite,
            FileShare.None,
            bufferSize: 81920,
            FileOptions.DeleteOnClose | FileOptions.Asynchronous);
        await request.Content.CopyToAsync(copy, cancellationToken);

        var video = VideoContainerInspector.Sanitize(copy);
        if (video.Status == VideoInspectionStatus.NotVideo)
        {
            return Refuse(HttpStatusCode.UnsupportedMediaType, "Only MP4, MOV and WebM videos are supported.", ApiErrorCodes.VideoTypeNotAllowed);
        }

        if (video.Status != VideoInspectionStatus.Ok)
        {
            return UnprocessableEntity<UploadListingVideoResponse>("The video could not be read.", ApiErrorCodes.VideoUnreadable);
        }

        if (video.DurationSeconds > limits.MaxSeconds + DurationToleranceSeconds)
        {
            return UnprocessableEntity<UploadListingVideoResponse>(
                $"The video must be at most {limits.MaxSeconds} seconds.",
                ApiErrorCodes.VideoTooLong);
        }

        var options = storageOptions.Value;
        if (options.MaxTotalStorageBytes > 0
            && await StorageUsage.BytesAsync(db, cancellationToken) + request.Length
            > options.MaxTotalStorageBytes - options.VideoReserveBytes)
        {
            return ServiceUnavailable<UploadListingVideoResponse>(
                "Media storage capacity limit reached. Video uploads are temporarily paused.",
                ApiErrorCodes.StorageQuotaExceeded);
        }

        var key = $"{ListingVideos.Prefix}/{ownerId:N}/{Guid.NewGuid():N}.{video.Extension}";
        var size = copy.Length;
        copy.Position = 0;
        try
        {
            await fileStorage.SaveAsync(key, copy, video.ContentType, cancellationToken);
        }
        catch (PrivateStorageUnconfiguredException)
        {
            return ServiceUnavailable<UploadListingVideoResponse>(
                "Video upload is temporarily unavailable.",
                ApiErrorCodes.PrivateStorageUnconfigured);
        }

        var row = new ListingVideo
        {
            Id = Guid.NewGuid(),
            OwnerId = ownerId,
            StorageKey = key,
            ContentType = video.ContentType,
            SizeBytes = size,
            DurationSeconds = Math.Round((decimal)video.DurationSeconds, 2),
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.ListingVideos.Add(row);
        await db.SaveChangesAsync(cancellationToken);

        return Created(new UploadListingVideoResponse(row.Id, row.DurationSeconds, row.SizeBytes));
    }

    private static Response<UploadListingVideoResponse> Refuse(HttpStatusCode status, string message, string code) =>
        new() { StatusCode = status, Succeeded = false, Message = message, ErrorCode = code };
}
