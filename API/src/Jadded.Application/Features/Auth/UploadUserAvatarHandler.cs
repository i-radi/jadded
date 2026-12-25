using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Application.Files;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Auth;

public sealed record UploadUserAvatarRequest(Stream? Content, long Length)
    : IRequest<Response<AuthUserDto>>;

public static partial class UserAvatarStorage
{
    public const string Prefix = "avatars";
    public const long MaxFileSizeBytes = UploadListingMediaHandler.MaxFileSizeBytes;

    public static string OwnerFolder(Guid userId) => userId.ToString("N");

    public static string KeyFor(string ownerFolder, string fileName) => $"{Prefix}/{ownerFolder}/{fileName}";

    public static string FallbackUrl(Guid userId, string fileName) =>
        $"/api/auth/avatars/{OwnerFolder(userId)}/{fileName}";

    /// <summary>Best-effort delete: a storage failure is logged and never fails the caller's request.</summary>
    public static async Task TryDeleteAsync(IFileStorage fileStorage, string? storageKey, ILogger logger)
    {
        ArgumentNullException.ThrowIfNull(fileStorage);
        if (string.IsNullOrWhiteSpace(storageKey))
        {
            return;
        }

        try
        {
            await fileStorage.DeleteAsync(storageKey, CancellationToken.None);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogDeleteFailed(logger, storageKey, ex);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Could not delete avatar object '{StorageKey}'; it is left orphaned in storage")]
    private static partial void LogDeleteFailed(ILogger logger, string storageKey, Exception exception);
}

public sealed class UploadUserAvatarHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IFileStorage fileStorage,
    IImageProcessor images,
    TimeProvider timeProvider,
    ILogger<UploadUserAvatarHandler> logger)
    : ResponseHandler, IRequestHandler<UploadUserAvatarRequest, Response<AuthUserDto>>
{
    public async Task<Response<AuthUserDto>> Handle(UploadUserAvatarRequest request, CancellationToken cancellationToken)
    {
        if (request.Content is null)
        {
            return UnprocessableEntity<AuthUserDto>(
                "A JPEG, PNG, or WebP image is required.",
                ApiErrorCodes.InvalidFileType);
        }

        if (request.Length <= 0 || request.Length > UserAvatarStorage.MaxFileSizeBytes)
        {
            return UnprocessableEntity<AuthUserDto>(
                "The photo must be between 1 byte and 5 MB.",
                ApiErrorCodes.FileTooLarge);
        }

        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == currentUser.Id, cancellationToken);
        if (user is null)
        {
            return NotFound<AuthUserDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (user.IsBanned)
        {
            return Forbidden<AuthUserDto>("This account has been banned.", ApiErrorCodes.UserBanned);
        }

        await using var buffered = new MemoryStream();
        await request.Content.CopyToAsync(buffered, cancellationToken);
        if (buffered.Length > UserAvatarStorage.MaxFileSizeBytes)
        {
            return UnprocessableEntity<AuthUserDto>(
                "The photo must be between 1 byte and 5 MB.",
                ApiErrorCodes.FileTooLarge);
        }

        buffered.Position = 0;
        var header = new byte[12];
        var read = await UploadListingMediaHandler.ReadHeaderBytesAsync(buffered, header, cancellationToken);
        buffered.Position = 0;

        var detected = UploadListingMediaHandler.DetectImageType(header.AsSpan(0, read));
        if (detected is null)
        {
            return UnprocessableEntity<AuthUserDto>(
                "Only JPEG, PNG, and WebP images are supported.",
                ApiErrorCodes.InvalidFileType);
        }

        var (contentType, extension) = detected.Value;
        // Re-encoded before storing, so no camera or location data is ever kept.
        var image = await images.SanitizeAsync(buffered.ToArray(), contentType, withThumbnail: false, cancellationToken);
        if (image.Status != ImageProcessStatus.Ok)
        {
            return UnprocessableEntity<AuthUserDto>(
                image.Status == ImageProcessStatus.DimensionsTooLarge
                    ? $"Images may be at most {IImageProcessor.MaxSide} pixels on a side."
                    : "The image could not be read.",
                image.Status == ImageProcessStatus.DimensionsTooLarge ? ApiErrorCodes.FileTooLarge : ApiErrorCodes.InvalidFileType);
        }

        var fileName = $"{Guid.NewGuid():N}.{extension}";
        var storageKey = UserAvatarStorage.KeyFor(UserAvatarStorage.OwnerFolder(user.Id), fileName);

        using (var content = new MemoryStream(image.Content))
        {
            await fileStorage.SaveAsync(storageKey, content, contentType, cancellationToken);
        }

        var previousKey = user.AvatarStorageKey;
        user.AvatarStorageKey = storageKey;
        user.AvatarUrl = fileStorage.GetPublicUrl(storageKey) ?? UserAvatarStorage.FallbackUrl(user.Id, fileName);
        user.UpdatedAt = timeProvider.GetUtcNow().UtcDateTime;

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            // The row still points at the previous avatar: do not leave the new object orphaned.
            await UserAvatarStorage.TryDeleteAsync(fileStorage, storageKey, logger);
            throw;
        }

        await UserAvatarStorage.TryDeleteAsync(fileStorage, previousKey, logger);

        return Success(await AuthMapper.ToDtoAsync(db, user, cancellationToken));
    }
}
