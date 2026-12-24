using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.Listings;

public sealed record ListPublicListingsRequest(
    Guid? GovernorateId = null,
    Guid? DistrictId = null,
    int? RadiusKm = null,
    Guid? CategoryId = null,
    string? Condition = null,
    decimal? MinPrice = null,
    decimal? MaxPrice = null,
    bool IndividualsOnly = false,
    string? Search = null,
    int Page = 1,
    int PageSize = 20) : IRequest<Response<PagedResult<PublicListingSummaryDto>>>;

/// <summary>
/// Public discovery feed (STORY-021/022). Results never leave the scope governorate, whatever the seller's plan.
/// </summary>
public sealed class ListPublicListingsHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IAppSettingsStore settings,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ListPublicListingsRequest, Response<PagedResult<PublicListingSummaryDto>>>
{
    public const string DefaultGovernorateSlug = "alexandria";
    public const int MaxPageSize = 50;
    public const int MaxSearchLength = 100;
    public static readonly IReadOnlyList<int> AllowedRadiiKm = [0, 10, 25];

    public async Task<Response<PagedResult<PublicListingSummaryDto>>> Handle(
        ListPublicListingsRequest request,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        // Contract: invalid filter values are 422 (the validation pipeline would answer 400).
        if (Validate(request) is { } invalid)
        {
            return UnprocessableEntity<PagedResult<PublicListingSummaryDto>>(invalid, ApiErrorCodes.ValidationError);
        }

        District? originDistrict = null;
        Governorate? governorate;

        if (request.DistrictId is { } districtId)
        {
            originDistrict = await db.Districts.AsNoTracking().FirstOrDefaultAsync(d => d.Id == districtId, cancellationToken);
            if (originDistrict is null)
            {
                return NotFound<PagedResult<PublicListingSummaryDto>>("District not found.", ApiErrorCodes.DistrictNotFound);
            }

            // The origin district's governorate is the scope, even when a different governorateId was sent.
            var scopeId = originDistrict.GovernorateId;
            governorate = await db.Governorates.AsNoTracking().FirstOrDefaultAsync(g => g.Id == scopeId, cancellationToken);
            if (governorate is null)
            {
                return NotFound<PagedResult<PublicListingSummaryDto>>("Governorate not found.", ApiErrorCodes.GovernorateNotFound);
            }
        }
        else if (request.GovernorateId is { } governorateId)
        {
            governorate = await db.Governorates.AsNoTracking().FirstOrDefaultAsync(g => g.Id == governorateId, cancellationToken);
            if (governorate is null)
            {
                return NotFound<PagedResult<PublicListingSummaryDto>>("Governorate not found.", ApiErrorCodes.GovernorateNotFound);
            }
        }
        else
        {
            governorate = await db.Governorates
                              .AsNoTracking()
                              .FirstOrDefaultAsync(g => g.Slug == DefaultGovernorateSlug && g.IsActive, cancellationToken)
                          ?? await db.Governorates
                              .AsNoTracking()
                              .Where(g => g.IsActive)
                              .OrderBy(g => g.DisplayOrder)
                              .ThenBy(g => g.NameEn)
                              .FirstOrDefaultAsync(cancellationToken);
        }

        if (governorate is null || !governorate.IsActive || originDistrict is { IsActive: false })
        {
            return Success(Empty(request));
        }

        FeedOrigin? origin = originDistrict is null
            ? null
            : new FeedOrigin((double)originDistrict.Latitude, (double)originDistrict.Longitude, originDistrict.Id);

        IReadOnlyCollection<Guid>? districtIds = null;
        if (originDistrict is not null && origin is not null && request.RadiusKm is { } radiusKm)
        {
            districtIds = radiusKm == 0
                ? [originDistrict.Id]
                : await DistrictsWithinAsync(originDistrict, origin, radiusKm, cancellationToken);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var filter = new FeedFilter(
            governorate.Id,
            districtIds,
            request.CategoryId,
            string.IsNullOrWhiteSpace(request.Condition) ? null : request.Condition,
            request.MinPrice,
            request.MaxPrice,
            request.IndividualsOnly,
            request.Search);

        var listings = PublicListingQueries.Filtered(db, now, filter);
        if (currentUser.IsAuthenticated)
        {
            var viewer = currentUser.Id;
            listings = listings.Where(l => !db.UserBlocks.Any(b => b.BlockerId == viewer && b.BlockedId == l.SellerId));
        }

        var totalCount = await listings.CountAsync(cancellationToken);
        if (totalCount == 0)
        {
            return Success(Empty(request));
        }

        var paidPlansEnabled = await settings.IsPaidPlansEnabledAsync(cancellationToken);
        var ranked = paidPlansEnabled
            ? PublicListingQueries.RankedIds(
                db,
                listings,
                now,
                await PublicListingQueries.GetBoostWeightAsync(db, cancellationToken),
                origin)
            : PublicListingQueries.FreeLaunchRankedIds(db, listings, origin);
        var pageIds = await ranked
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToListAsync(cancellationToken);

        var items = await PublicListingQueries.LoadSummariesAsync(db, pageIds, currentUser.Id, now, origin, paidPlansEnabled, cancellationToken);

        return Success(new PagedResult<PublicListingSummaryDto>(items, request.Page, request.PageSize, totalCount));
    }

    private async Task<IReadOnlyCollection<Guid>> DistrictsWithinAsync(
        District originDistrict,
        FeedOrigin origin,
        int radiusKm,
        CancellationToken ct)
    {
        // Bounding-box prefilter in the database, exact Haversine check in memory.
        var box = GeoDistance.BoundingBox(origin.Latitude, origin.Longitude, radiusKm);
        var minLat = (decimal)box.MinLat;
        var maxLat = (decimal)box.MaxLat;
        var minLon = (decimal)box.MinLon;
        var maxLon = (decimal)box.MaxLon;
        var governorateId = originDistrict.GovernorateId;

        var candidates = await db.Districts
            .AsNoTracking()
            .Where(d => d.GovernorateId == governorateId
                        && d.IsActive
                        && d.Latitude >= minLat
                        && d.Latitude <= maxLat
                        && d.Longitude >= minLon
                        && d.Longitude <= maxLon)
            .Select(d => new { d.Id, d.Latitude, d.Longitude })
            .ToListAsync(ct);

        var ids = candidates
            .Where(d => GeoDistance.HaversineKm(origin.Latitude, origin.Longitude, (double)d.Latitude, (double)d.Longitude) <= radiusKm)
            .Select(d => d.Id)
            .ToHashSet();

        ids.Add(originDistrict.Id);
        return ids;
    }

    private static string? Validate(ListPublicListingsRequest request)
    {
        if (request.Page < 1)
        {
            return "Page must be at least 1.";
        }

        if (request.PageSize is < 1 or > MaxPageSize)
        {
            return $"PageSize must be between 1 and {MaxPageSize}.";
        }

        if (request.RadiusKm is { } radiusKm && !AllowedRadiiKm.Contains(radiusKm))
        {
            return "RadiusKm must be one of: 0, 10, 25.";
        }

        if (!string.IsNullOrWhiteSpace(request.Condition) && !ListingConditions.IsValid(request.Condition))
        {
            return "Condition must be one of: NewSealed, LikeNew, UsedGood, NeedsMaintenance.";
        }

        if (request.MinPrice is < 0 || request.MaxPrice is < 0)
        {
            return "MinPrice and MaxPrice must be zero or greater.";
        }

        if (request.MinPrice is { } minPrice && request.MaxPrice is { } maxPrice && minPrice > maxPrice)
        {
            return "MinPrice must not be greater than MaxPrice.";
        }

        if (request.Search is { Length: > MaxSearchLength })
        {
            return $"Search must be at most {MaxSearchLength} characters.";
        }

        return null;
    }

    private static PagedResult<PublicListingSummaryDto> Empty(ListPublicListingsRequest request) =>
        new([], request.Page, request.PageSize, 0);
}
