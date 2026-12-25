using MediatR;
using Microsoft.EntityFrameworkCore;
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
/// Buyer-facing listing detail (STORY-023). Counts one view per open by anyone except the seller and never
/// returns the seller's phone number.
/// </summary>
public sealed class GetPublicListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IPersistenceOperations persistence,
    IAppSettingsStore settings,
    TimeProvider timeProvider)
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
        if (!isOwner)
        {
            await PublicListingQueries.IncrementCounterAsync(db, persistence, listing.Id, ListingCounter.View, cancellationToken);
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
            isSellerBlocked));
    }
}
