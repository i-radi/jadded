using Jadded.Application.Common;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.AdminListings;

public sealed record AdminListingSummaryDto(
    Guid Id,
    string Title,
    decimal PriceEgp,
    string Status,
    Guid SellerId,
    string SellerName,
    string SellerEmail,
    string? CoverPhotoUrl,
    int OpenReportsCount,
    DateTime? ApprovedAt,
    DateTime? ExpiresAt,
    DateTime CreatedAt,
    string? CoverThumbnailUrl = null);

public sealed record TakedownListingBody(string Reason);

internal static class AdminListingDataTableMap
{
    public static readonly DataTableFieldMap<Listing> Instance =
        new DataTableFieldMap<Listing>()
            .AddDateTime("createdAt", x => x.CreatedAt, isDefaultDesc: true)
            .AddDecimal("priceEgp", x => x.PriceEgp)
            .AddString("title", x => x.Title)
            .AddGuid("sellerId", x => x.SellerId)
            .AddGuid("categoryId", x => x.CategoryId)
            .AddGuid("districtId", x => x.DistrictId);
}
