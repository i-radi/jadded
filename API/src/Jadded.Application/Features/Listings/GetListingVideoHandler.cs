using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Files;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Listings;

public sealed record GetListingVideoRequest(Guid ListingId) : IRequest<Response<ListingVideoLinkDto>>;

public sealed record ListingVideoLinkDto(string Url, DateTime ExpiresAt, string ContentType);

/// <summary>
/// Signed addresses for the local storage provider, which cannot sign its own. The key lives only in this
/// process, which is enough for development.
/// </summary>
public static class LocalVideoLinks
{
    private static readonly byte[] Key = RandomNumberGenerator.GetBytes(32);

    public static string Url(Guid listingId, Guid videoId, DateTime expiresAt)
    {
        var expires = new DateTimeOffset(expiresAt, TimeSpan.Zero).ToUnixTimeSeconds();
        return string.Create(
            CultureInfo.InvariantCulture,
            $"/api/listings/{listingId}/video/content?video={videoId}&expires={expires}&signature={Sign(videoId, expires)}");
    }

    public static bool IsValid(Guid videoId, long expires, string? signature, DateTimeOffset now) =>
        signature is not null
        && expires >= now.ToUnixTimeSeconds()
        && CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(signature),
            Encoding.ASCII.GetBytes(Sign(videoId, expires)));

    private static string Sign(Guid videoId, long expires) =>
        Convert.ToHexStringLower(HMACSHA256.HashData(Key, Encoding.ASCII.GetBytes(
            string.Create(CultureInfo.InvariantCulture, $"{videoId:N}.{expires}"))));
}

/// <summary>Who may watch: everyone while the listing is visible, the seller and Admins in any status.</summary>
public sealed class GetListingVideoHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IFileStorage fileStorage,
    IOptions<FileStorageOptions> storageOptions,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<GetListingVideoRequest, Response<ListingVideoLinkDto>>
{
    public static readonly TimeSpan LinkLifetime = TimeSpan.FromMinutes(10);

    public async Task<Response<ListingVideoLinkDto>> Handle(
        GetListingVideoRequest request,
        CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var isAdmin = string.Equals(currentUser.Role, UserRoles.Admin, StringComparison.Ordinal);
        var userId = currentUser.UserId;

        var allowed = await PublicListingQueries.Visible(db, now).AnyAsync(l => l.Id == request.ListingId, cancellationToken)
            || (isAdmin && await db.Listings.IgnoreQueryFilters().AnyAsync(l => l.Id == request.ListingId, cancellationToken))
            || (userId != null && await db.Listings.AnyAsync(l => l.Id == request.ListingId && l.SellerId == userId, cancellationToken));

        var video = allowed
            ? await db.ListingVideos.AsNoTracking()
                .FirstOrDefaultAsync(v => v.ListingId == request.ListingId && v.RemovedAt == null, cancellationToken)
            : null;
        if (video is null)
        {
            return NotFound<ListingVideoLinkDto>("Video not found.", ApiErrorCodes.ListingNotFound);
        }

        var expiresAt = now.Add(LinkLifetime);
        var url = string.Equals(storageOptions.Value.Provider, "local", StringComparison.OrdinalIgnoreCase)
            ? LocalVideoLinks.Url(request.ListingId, video.Id, expiresAt)
            : fileStorage.CreatePresignedDownload(video.StorageKey, LinkLifetime);

        return url is null
            ? ServiceUnavailable<ListingVideoLinkDto>("Video playback is temporarily unavailable.", ApiErrorCodes.PrivateStorageUnconfigured)
            : Success(new ListingVideoLinkDto(url, expiresAt, video.ContentType));
    }
}
