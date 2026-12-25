using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Domain.Geo;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Listings;

/// <summary>What is still said about a sold or expired listing: no seller, description or contact data.</summary>
public sealed record UnavailableListingDto(
    string State,
    string Title,
    string? CoverThumbnailUrl,
    Guid CategoryId,
    string CategorySlug,
    string CategoryNameAr,
    string CategoryNameEn,
    Guid DistrictId,
    string DistrictSlug,
    string DistrictNameAr,
    string DistrictNameEn,
    DateTime Since,
    IReadOnlyList<PublicListingSummaryDto> Similar);

public sealed record GetUnavailableListingRequest(Guid Id) : IRequest<Response<UnavailableListingDto>>;

public sealed class GetUnavailableListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IAppSettingsStore settings,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<GetUnavailableListingRequest, Response<UnavailableListingDto>>
{
    public const string Sold = "sold";
    public const string Expired = "expired";
    public const int VisibleForDays = 90;
    public const int MaxSimilar = 8;
    public const double SimilarRadiusKm = 25.0;

    public async Task<Response<UnavailableListingDto>> Handle(
        GetUnavailableListingRequest request,
        CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var oldest = now.AddDays(-VisibleForDays);

        // Deleted listings are hidden by the query filter; banned and deleted sellers by the condition.
        var listing = await db.Listings
            .AsNoTracking()
            .Where(l => l.Id == request.Id && db.Users.Any(u => u.Id == l.SellerId && !u.IsBanned))
            .FirstOrDefaultAsync(cancellationToken);

        (string State, DateTime? Since) gone = listing switch
        {
            { Status: ListingStatuses.Sold } => (Sold, listing.SoldAt),
            { Status: ListingStatuses.Expired } => (Expired, listing.ExpiresAt),
            { Status: ListingStatuses.Approved } when listing.ExpiresAt <= now => (Expired, listing.ExpiresAt),
            _ => (string.Empty, null),
        };

        if (listing is null || gone.Since is not { } since || since < oldest)
        {
            return NotFound<UnavailableListingDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        var category = await db.Categories.AsNoTracking().FirstAsync(c => c.Id == listing.CategoryId, cancellationToken);
        var district = await db.Districts.AsNoTracking().FirstAsync(d => d.Id == listing.DistrictId, cancellationToken);
        var cover = await db.ListingPhotos
            .AsNoTracking()
            .Where(p => p.ListingId == listing.Id)
            .OrderByDescending(p => p.IsCover)
            .ThenBy(p => p.SortOrder)
            .Select(p => new { p.Url, p.ThumbnailUrl })
            .FirstOrDefaultAsync(cancellationToken);

        return Success(new UnavailableListingDto(
            gone.State,
            listing.Title,
            // This view has no other picture field, so an old photo without a thumbnail shows in full.
            cover?.ThumbnailUrl ?? cover?.Url,
            category.Id,
            category.Slug,
            category.NameAr,
            category.NameEn,
            district.Id,
            district.Slug,
            district.NameAr,
            district.NameEn,
            since,
            await SimilarAsync(listing, category.ParentId, district, now, cancellationToken)));
    }

    /// <summary>Same subcategory first, then its siblings; individuals before merchants; newest first.</summary>
    private async Task<IReadOnlyList<PublicListingSummaryDto>> SimilarAsync(
        Listing listing,
        Guid? parentCategoryId,
        District district,
        DateTime now,
        CancellationToken ct)
    {
        var origin = new FeedOrigin((double)district.Latitude, (double)district.Longitude, district.Id);
        var nearby = (await db.Districts.AsNoTracking().Where(d => d.IsActive)
                .Select(d => new { d.Id, d.Latitude, d.Longitude })
                .ToListAsync(ct))
            .Where(d => GeoDistance.HaversineKm(origin.Latitude, origin.Longitude, (double)d.Latitude, (double)d.Longitude) <= SimilarRadiusKm)
            .Select(d => d.Id)
            .ToList();

        var leaf = listing.CategoryId;
        var family = parentCategoryId ?? leaf;
        var id = listing.Id;
        var query = PublicListingQueries.Visible(db, now)
            .Where(l => l.Id != id
                        && nearby.Contains(l.DistrictId)
                        && (l.CategoryId == leaf
                            || l.CategoryId == family
                            || db.Categories.Any(c => c.Id == l.CategoryId && c.ParentId == family)));

        var viewer = currentUser.Id;
        if (currentUser.IsAuthenticated)
        {
            query = query.Where(l => !db.UserBlocks.Any(b => b.BlockerId == viewer && b.BlockedId == l.SellerId));
        }

        var ids = await query
            .OrderBy(l => l.CategoryId == leaf ? 0 : 1)
            .ThenBy(l => db.Users.Any(u => u.Id == l.SellerId && u.AccountType == UserAccountTypes.Merchant))
            .ThenByDescending(l => l.CreatedAt)
            .ThenBy(l => l.Id)
            .Select(l => l.Id)
            .Take(MaxSimilar)
            .ToListAsync(ct);

        var paidPlansEnabled = await settings.IsPaidPlansEnabledAsync(ct);
        return await PublicListingQueries.LoadSummariesAsync(db, ids, viewer, now, origin, paidPlansEnabled, ct);
    }
}
