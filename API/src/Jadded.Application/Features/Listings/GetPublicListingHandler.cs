using System.Text.RegularExpressions;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Blocks;
using Jadded.Application.Features.Config;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Listings;

public sealed record GetPublicListingRequest(Guid Id) : IRequest<Response<PublicListingDetailDto>>;

/// <summary>
/// Buyer-facing listing detail (STORY-023). Counts one view per visitor per day (STORY-061) and never
/// returns the seller's phone number.
/// </summary>
public sealed partial class GetPublicListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IPersistenceOperations persistence,
    IAppSettingsStore settings,
    TimeProvider timeProvider,
    IListingViewRecorder views,
    IRequestHeaderAccessor headers,
    ILogger<GetPublicListingHandler> logger)
    : ResponseHandler, IRequestHandler<GetPublicListingRequest, Response<PublicListingDetailDto>>
{
    public async Task<Response<PublicListingDetailDto>> Handle(
        GetPublicListingRequest request,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var listing = await PublicListingQueries.Visible(db, now)
            .FirstOrDefaultAsync(l => l.Id == request.Id, cancellationToken);

        if (listing is null)
        {
            return NotFound<PublicListingDetailDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        var seller = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == listing.SellerId, cancellationToken);
        if (seller is null)
        {
            return NotFound<PublicListingDetailDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        var category = await db.Categories.AsNoTracking().FirstOrDefaultAsync(c => c.Id == listing.CategoryId, cancellationToken);
        var governorate = await db.Governorates.AsNoTracking().FirstOrDefaultAsync(g => g.Id == listing.GovernorateId, cancellationToken);
        var district = await db.Districts.AsNoTracking().FirstOrDefaultAsync(d => d.Id == listing.DistrictId, cancellationToken);

        var photos = await db.ListingPhotos
            .AsNoTracking()
            .Where(p => p.ListingId == listing.Id)
            .OrderBy(p => p.SortOrder)
            .Select(p => new PublicListingPhotoDto(p.Id, p.Url, p.SortOrder, p.IsCover, p.ThumbnailUrl))
            .ToListAsync(cancellationToken);

        var viewerId = currentUser.Id;
        var isOwner = currentUser.IsAuthenticated && listing.SellerId == viewerId;
        var isFavorite = currentUser.IsAuthenticated
                         && await db.ListingFavorites
                             .AsNoTracking()
                             .AnyAsync(f => f.UserId == viewerId && f.ListingId == listing.Id, cancellationToken);

        var isSellerBlocked = currentUser.IsAuthenticated
                              && await db.HasBlockedAsync(viewerId, listing.SellerId, cancellationToken);

        var viewCount = listing.ViewCount;
        if (!isOwner && await TryCountViewAsync(listing.Id, cancellationToken))
        {
            viewCount++;
        }

        return Success(new PublicListingDetailDto(
            listing.Id,
            listing.Title,
            listing.Description,
            listing.PriceEgp,
            listing.IsNegotiable,
            listing.Condition,
            listing.DefectDescription,
            listing.HasDelivery,
            listing.IsFeatured
                && listing.FeaturedUntil is { } featuredUntil
                && featuredUntil > now
                && await settings.IsPaidPlansEnabledAsync(cancellationToken),
            listing.AttributesJson,
            listing.CategoryId,
            category?.NameAr ?? string.Empty,
            category?.NameEn ?? string.Empty,
            listing.GovernorateId,
            governorate?.NameAr ?? string.Empty,
            governorate?.NameEn ?? string.Empty,
            listing.DistrictId,
            district?.NameAr ?? string.Empty,
            district?.NameEn ?? string.Empty,
            photos,
            new PublicListingSellerDto(
                seller.Id,
                seller.FullName,
                string.IsNullOrWhiteSpace(seller.AccountType) ? UserAccountTypes.Individual : seller.AccountType,
                seller.ShowroomName,
                seller.IsVerifiedMerchant,
                seller.CreatedAt,
                seller.AvatarUrl),
            viewCount,
            isFavorite,
            isOwner,
            listing.CreatedAt,
            listing.ApprovedAt,
            isSellerBlocked,
            await db.ListingVideos.AnyAsync(v => v.ListingId == listing.Id && v.RemovedAt == null, cancellationToken)));
    }

    /// <summary>Admins, crawlers and link previews are not views. A failure never fails the page.</summary>
    private async Task<bool> TryCountViewAsync(Guid listingId, CancellationToken cancellationToken)
    {
        var userAgent = headers.GetHeader("User-Agent");
        if (currentUser.Role == UserRoles.Admin || string.IsNullOrWhiteSpace(userAgent) || Crawler().IsMatch(userAgent))
        {
            return false;
        }

        try
        {
            return await persistence.ExecuteTransactionAsync(
                async transaction =>
                {
                    var counted = await views.TryMarkAsync(
                        listingId, currentUser.UserId, currentUser.IpAddress, userAgent, cancellationToken);
                    if (counted)
                    {
                        await PublicListingQueries.IncrementCounterAsync(db, persistence, listingId, ListingCounter.View, cancellationToken);
                    }

                    if (transaction is not null)
                    {
                        await transaction.CommitAsync(cancellationToken);
                    }

                    return counted;
                },
                cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // Only the exception type: its message could carry the viewer's hash.
            LogViewFailed(logger, listingId, ex.GetType().Name);
            return false;
        }
    }

    [GeneratedRegex(@"(?<!cu)bot(?![a-z])|crawler|spider|slurp|facebookexternalhit|whatsapp|telegram|preview|headless|curl|wget", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Crawler();

    [LoggerMessage(Level = LogLevel.Warning, Message = "A view of listing {ListingId} was not counted: {Error}")]
    private static partial void LogViewFailed(ILogger logger, Guid listingId, string error);
}
