using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Geo;
using Jadded.Domain.Listings;
using Jadded.Domain.Subscriptions;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Listings;

public enum ListingCounter
{
    View,
    PhoneClick,
    WhatsAppClick,
}

/// <summary>The buyer's origin district centre, used for distance filtering, ordering and display.</summary>
public sealed record FeedOrigin(double Latitude, double Longitude, Guid? DistrictId = null);

public static class FeedSorts
{
    /// <summary>The default: distance bands (or plan priority) as before.</summary>
    public const string Nearest = "nearest";
    public const string Newest = "newest";
    public const string PriceAscending = "price_asc";
    public const string PriceDescending = "price_desc";

    public static bool IsValid(string sort) => sort is Nearest or Newest or PriceAscending or PriceDescending;
}

public sealed record FeedFilter(
    Guid GovernorateId,
    IReadOnlyCollection<Guid>? DistrictIds,
    Guid? CategoryId,
    string? Condition,
    decimal? MinPrice,
    decimal? MaxPrice,
    bool IndividualsOnly,
    string? Search,
    bool HasVideo = false);

/// <summary>Shared building blocks for everything a buyer can see: feed, detail, contact reveal and favorites.</summary>
public static class PublicListingQueries
{
    private const double EarthRadiusKm = 6371.0;
    private const double DegreesToRadians = Math.PI / 180.0;
    private const double NearBandKm = 10.0;
    private const double FarBandKm = 25.0;

    /// <summary>
    /// Publicly visible = Approved, not soft-deleted (global query filter), not expired, seller neither
    /// banned nor deleted, and both the governorate and the district are active.
    /// </summary>
    public static IQueryable<Listing> Visible(IApplicationDBContext db, DateTime now)
    {
        ArgumentNullException.ThrowIfNull(db);

        return db.Listings
            .AsNoTracking()
            .Where(l => l.Status == ListingStatuses.Approved
                        && (l.ExpiresAt == null || l.ExpiresAt > now)
                        && db.Users.Any(u => u.Id == l.SellerId && !u.IsBanned)
                        && db.Governorates.Any(g => g.Id == l.GovernorateId && g.IsActive)
                        && db.Districts.Any(d => d.Id == l.DistrictId && d.IsActive));
    }

    /// <summary>Visible listings inside one governorate, narrowed by the buyer's filters.</summary>
    public static IQueryable<Listing> Filtered(IApplicationDBContext db, DateTime now, FeedFilter filter)
    {
        ArgumentNullException.ThrowIfNull(filter);

        var governorateId = filter.GovernorateId;
        var query = Visible(db, now).Where(l => l.GovernorateId == governorateId);

        if (filter.DistrictIds is not null)
        {
            var districtIds = filter.DistrictIds.ToList();
            query = query.Where(l => districtIds.Contains(l.DistrictId));
        }

        if (filter.CategoryId is { } categoryId)
        {
            query = query.Where(l => l.CategoryId == categoryId
                                     || db.Categories.Any(c => c.Id == l.CategoryId && c.ParentId == categoryId));
        }

        if (!string.IsNullOrWhiteSpace(filter.Condition))
        {
            var condition = filter.Condition;
            query = query.Where(l => l.Condition == condition);
        }

        if (filter.MinPrice is { } minPrice)
        {
            query = query.Where(l => l.PriceEgp >= minPrice);
        }

        if (filter.MaxPrice is { } maxPrice)
        {
            query = query.Where(l => l.PriceEgp <= maxPrice);
        }

        if (filter.IndividualsOnly)
        {
            query = query.Where(l => !db.Users.Any(u => u.Id == l.SellerId && u.AccountType == UserAccountTypes.Merchant));
        }

        if (filter.HasVideo)
        {
            query = query.Where(l => db.ListingVideos.Any(v => v.ListingId == l.Id && v.RemovedAt == null));
        }

        return ListingSearch.Apply(db, query, filter.Search);
    }

    /// <summary>
    /// The sorts a buyer picks (STORY-061, R65): pure order, plan weight and boosts ignored, individuals
    /// first only between equals.
    /// </summary>
    public static IQueryable<Guid> SortedIds(IApplicationDBContext db, IQueryable<Listing> listings, string sort)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(listings);

        var rows = listings.Select(l => new
        {
            l.Id,
            l.CreatedAt,
            l.PriceEgp,
            IsMerchant = db.Users.Any(u => u.Id == l.SellerId && u.AccountType == UserAccountTypes.Merchant),
        });

        var ordered = sort switch
        {
            FeedSorts.PriceAscending => rows.OrderBy(x => x.PriceEgp).ThenBy(x => x.IsMerchant).ThenByDescending(x => x.CreatedAt),
            FeedSorts.PriceDescending => rows.OrderByDescending(x => x.PriceEgp).ThenBy(x => x.IsMerchant).ThenByDescending(x => x.CreatedAt),
            _ => rows.OrderByDescending(x => x.CreatedAt).ThenBy(x => x.IsMerchant),
        };

        return ordered.ThenBy(x => x.Id).Select(x => x.Id);
    }

    /// <summary>The governorate a feed shows when neither a governorate nor a district is asked for.</summary>
    public static async Task<Governorate?> DefaultGovernorateAsync(IApplicationDBContext db, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(db);

        return await db.Governorates
                   .AsNoTracking()
                   .FirstOrDefaultAsync(g => g.Slug == ListPublicListingsHandler.DefaultGovernorateSlug && g.IsActive, ct)
               ?? await db.Governorates
                   .AsNoTracking()
                   .Where(g => g.IsActive)
                   .OrderBy(g => g.DisplayOrder)
                   .ThenBy(g => g.NameEn)
                   .FirstOrDefaultAsync(ct);
    }

    /// <summary>
    /// Orders by priority DESC, distance ASC (0 when there is no origin), CreatedAt DESC, Id, entirely in the
    /// database so paging stays there too. Priority = max(seller's active plan weight, boost weight), where an
    /// active boost is worth <paramref name="boostWeight"/> (the highest active plan weight).
    /// Distance is the Haversine distance between district centres, compared at the 0.1 km it is shown at.
    /// </summary>
    public static IQueryable<Guid> RankedIds(
        IApplicationDBContext db,
        IQueryable<Listing> listings,
        DateTime now,
        int boostWeight,
        FeedOrigin? origin)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(listings);

        var originLatRad = (origin?.Latitude ?? 0.0) * DegreesToRadians;
        var originLonRad = (origin?.Longitude ?? 0.0) * DegreesToRadians;
        var cosOriginLat = Math.Cos(originLatRad);
        var hasOrigin = origin is not null;

        var ranked =
            from l in listings
            join d in db.Districts on l.DistrictId equals d.Id
            select new
            {
                l.Id,
                l.CreatedAt,
                Priority = Math.Max(
                    db.UserSubscriptions
                        .Where(s => s.UserId == l.SellerId
                                    && s.Status == SubscriptionStatuses.Active
                                    && s.StartsAt <= now
                                    && s.EndsAt > now)
                        .Join(db.SubscriptionPlans, s => s.PlanId, p => p.Id, (s, p) => (int?)p.PriorityWeight)
                        .Max() ?? 0,
                    l.IsFeatured && l.FeaturedUntil != null && l.FeaturedUntil > now ? boostWeight : 0),
                DistanceTenths = !hasOrigin
                    ? 0.0
                    : Math.Round(
                        10.0 * 2.0 * EarthRadiusKm * Math.Asin(Math.Sqrt(Math.Min(
                            1.0,
                            Math.Pow(Math.Sin((((double)d.Latitude * DegreesToRadians) - originLatRad) / 2.0), 2.0)
                            + (cosOriginLat
                               * Math.Cos((double)d.Latitude * DegreesToRadians)
                               * Math.Pow(Math.Sin((((double)d.Longitude * DegreesToRadians) - originLonRad) / 2.0), 2.0)))))),
            };

        return ranked
            .OrderByDescending(x => x.Priority)
            .ThenBy(x => x.DistanceTenths)
            .ThenByDescending(x => x.CreatedAt)
            .ThenBy(x => x.Id)
            .Select(x => x.Id);
    }

    /// <summary>
    /// Ordering while paid plans are disabled (STORY-055): distance band ASC, Individual before Merchant,
    /// CreatedAt DESC, Id. Bands: 0 = the selected district, 1 = up to 10 km, 2 = up to 25 km, 3 = beyond;
    /// without an origin everything is in one band. Plan weights and boosts are ignored. Runs in the database.
    /// </summary>
    public static IQueryable<Guid> FreeLaunchRankedIds(
        IApplicationDBContext db,
        IQueryable<Listing> listings,
        FeedOrigin? origin)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(listings);

        var originLatRad = (origin?.Latitude ?? 0.0) * DegreesToRadians;
        var originLonRad = (origin?.Longitude ?? 0.0) * DegreesToRadians;
        var cosOriginLat = Math.Cos(originLatRad);
        var originDistrictId = origin?.DistrictId ?? Guid.Empty;
        var hasOrigin = origin is not null;

        var measured =
            from l in listings
            join d in db.Districts on l.DistrictId equals d.Id
            select new
            {
                l.Id,
                l.CreatedAt,
                l.DistrictId,
                IsMerchant = db.Users.Any(u => u.Id == l.SellerId && u.AccountType == UserAccountTypes.Merchant),
                DistanceKm = !hasOrigin
                    ? 0.0
                    : 2.0 * EarthRadiusKm * Math.Asin(Math.Sqrt(Math.Min(
                        1.0,
                        Math.Pow(Math.Sin((((double)d.Latitude * DegreesToRadians) - originLatRad) / 2.0), 2.0)
                        + (cosOriginLat
                           * Math.Cos((double)d.Latitude * DegreesToRadians)
                           * Math.Pow(Math.Sin((((double)d.Longitude * DegreesToRadians) - originLonRad) / 2.0), 2.0))))),
            };

        return measured
            .OrderBy(x => !hasOrigin || x.DistrictId == originDistrictId
                ? 0
                : x.DistanceKm <= NearBandKm ? 1 : x.DistanceKm <= FarBandKm ? 2 : 3)
            .ThenBy(x => x.IsMerchant)
            .ThenByDescending(x => x.CreatedAt)
            .ThenBy(x => x.Id)
            .Select(x => x.Id);
    }

    /// <summary>The weight an active boost ranks with: the highest weight among active plans (0 when none exist).</summary>
    public static async Task<int> GetBoostWeightAsync(IApplicationDBContext db, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(db);

        return await db.SubscriptionPlans
            .AsNoTracking()
            .Where(p => p.IsActive)
            .MaxAsync(p => (int?)p.PriorityWeight, ct) ?? 0;
    }

    /// <summary>Loads feed cards for the given ids and returns them in the same order as <paramref name="orderedIds"/>.</summary>
    public static async Task<List<PublicListingSummaryDto>> LoadSummariesAsync(
        IApplicationDBContext db,
        IReadOnlyList<Guid> orderedIds,
        Guid viewerId,
        DateTime now,
        FeedOrigin? origin,
        bool paidPlansEnabled,
        CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(orderedIds);

        if (orderedIds.Count == 0)
        {
            return [];
        }

        var ids = orderedIds.ToList();
        var rows = await SummaryRows(db, ids, viewerId, now).ToListAsync(ct);
        var byId = rows.ToDictionary(r => r.Id);

        var result = new List<PublicListingSummaryDto>(ids.Count);
        foreach (var id in ids)
        {
            if (!byId.TryGetValue(id, out var row))
            {
                continue;
            }

            double? distanceKm = origin is not null && row.DistrictLatitude is { } lat && row.DistrictLongitude is { } lon
                ? Math.Round(GeoDistance.HaversineKm(origin.Latitude, origin.Longitude, (double)lat, (double)lon), 1)
                : null;

            result.Add(new PublicListingSummaryDto(
                row.Id,
                row.Title,
                row.PriceEgp,
                row.IsNegotiable,
                row.Condition,
                row.HasDelivery,
                paidPlansEnabled && row.BoostActive,
                row.CategoryId,
                row.CategoryNameAr ?? string.Empty,
                row.CategoryNameEn ?? string.Empty,
                row.GovernorateId,
                row.DistrictId,
                row.DistrictNameAr ?? string.Empty,
                row.DistrictNameEn ?? string.Empty,
                row.CoverPhotoUrl,
                distanceKm,
                row.SellerAccountType ?? UserAccountTypes.Individual,
                row.SellerIsVerifiedMerchant,
                row.IsFavorite,
                row.CreatedAt,
                row.CoverThumbnailUrl,
                row.HasVideo));
        }

        return result;
    }

    public static IQueryable<PublicListingSummaryRow> SummaryRows(
        IApplicationDBContext db,
        List<Guid> ids,
        Guid viewerId,
        DateTime now)
    {
        ArgumentNullException.ThrowIfNull(db);

        return db.Listings
            .AsNoTracking()
            .Where(l => ids.Contains(l.Id))
            .Select(l => new PublicListingSummaryRow
            {
                Id = l.Id,
                Title = l.Title,
                PriceEgp = l.PriceEgp,
                IsNegotiable = l.IsNegotiable,
                Condition = l.Condition,
                HasDelivery = l.HasDelivery,
                BoostActive = l.IsFeatured && l.FeaturedUntil != null && l.FeaturedUntil > now,
                CategoryId = l.CategoryId,
                CategoryNameAr = db.Categories.Where(c => c.Id == l.CategoryId).Select(c => c.NameAr).FirstOrDefault(),
                CategoryNameEn = db.Categories.Where(c => c.Id == l.CategoryId).Select(c => c.NameEn).FirstOrDefault(),
                GovernorateId = l.GovernorateId,
                DistrictId = l.DistrictId,
                DistrictNameAr = db.Districts.Where(d => d.Id == l.DistrictId).Select(d => d.NameAr).FirstOrDefault(),
                DistrictNameEn = db.Districts.Where(d => d.Id == l.DistrictId).Select(d => d.NameEn).FirstOrDefault(),
                DistrictLatitude = db.Districts.Where(d => d.Id == l.DistrictId).Select(d => (decimal?)d.Latitude).FirstOrDefault(),
                DistrictLongitude = db.Districts.Where(d => d.Id == l.DistrictId).Select(d => (decimal?)d.Longitude).FirstOrDefault(),
                CoverPhotoUrl = db.ListingPhotos
                    .Where(p => p.ListingId == l.Id)
                    .OrderByDescending(p => p.IsCover)
                    .ThenBy(p => p.SortOrder)
                    .Select(p => p.Url)
                    .FirstOrDefault(),
                CoverThumbnailUrl = db.ListingPhotos
                    .Where(p => p.ListingId == l.Id)
                    .OrderByDescending(p => p.IsCover)
                    .ThenBy(p => p.SortOrder)
                    .Select(p => p.ThumbnailUrl)
                    .FirstOrDefault(),
                SellerAccountType = db.Users.Where(u => u.Id == l.SellerId).Select(u => u.AccountType).FirstOrDefault(),
                SellerIsVerifiedMerchant = db.Users.Any(u => u.Id == l.SellerId && u.IsVerifiedMerchant),
                IsFavorite = db.ListingFavorites.Any(f => f.UserId == viewerId && f.ListingId == l.Id),
                CreatedAt = l.CreatedAt,
                HasVideo = db.ListingVideos.Any(v => v.ListingId == l.Id && v.RemovedAt == null),
            });
    }

    /// <summary>
    /// Adds 1 to a listing counter. On a relational database this is a single UPDATE ... SET x = x + 1, so
    /// concurrent opens never lose a count and the listing's audit columns stay untouched.
    /// </summary>
    public static async Task IncrementCounterAsync(
        IApplicationDBContext db,
        IPersistenceOperations persistence,
        Guid listingId,
        ListingCounter counter,
        CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(persistence);

        if (persistence.IsRelational)
        {
            var target = db.Listings.Where(l => l.Id == listingId);
            switch (counter)
            {
                case ListingCounter.PhoneClick:
                    await target.ExecuteUpdateAsync(s => s.SetProperty(l => l.PhoneClickCount, l => l.PhoneClickCount + 1), ct);
                    break;
                case ListingCounter.WhatsAppClick:
                    await target.ExecuteUpdateAsync(s => s.SetProperty(l => l.WhatsAppClickCount, l => l.WhatsAppClickCount + 1), ct);
                    break;
                default:
                    await target.ExecuteUpdateAsync(s => s.SetProperty(l => l.ViewCount, l => l.ViewCount + 1), ct);
                    break;
            }

            return;
        }

        var listing = await db.Listings.FirstOrDefaultAsync(l => l.Id == listingId, ct);
        if (listing is null)
        {
            return;
        }

        switch (counter)
        {
            case ListingCounter.PhoneClick:
                listing.PhoneClickCount++;
                break;
            case ListingCounter.WhatsAppClick:
                listing.WhatsAppClickCount++;
                break;
            default:
                listing.ViewCount++;
                break;
        }

        await db.SaveChangesAsync(ct);
    }
}

public sealed class PublicListingSummaryRow
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public decimal PriceEgp { get; set; }
    public bool IsNegotiable { get; set; }
    public string Condition { get; set; } = string.Empty;
    public bool HasDelivery { get; set; }
    public bool BoostActive { get; set; }
    public Guid CategoryId { get; set; }
    public string? CategoryNameAr { get; set; }
    public string? CategoryNameEn { get; set; }
    public Guid GovernorateId { get; set; }
    public Guid DistrictId { get; set; }
    public string? DistrictNameAr { get; set; }
    public string? DistrictNameEn { get; set; }
    public decimal? DistrictLatitude { get; set; }
    public decimal? DistrictLongitude { get; set; }
    public string? CoverPhotoUrl { get; set; }
    public string? CoverThumbnailUrl { get; set; }
    public string? SellerAccountType { get; set; }
    public bool SellerIsVerifiedMerchant { get; set; }
    public bool IsFavorite { get; set; }
    public DateTime CreatedAt { get; set; }
    public bool HasVideo { get; set; }
}
