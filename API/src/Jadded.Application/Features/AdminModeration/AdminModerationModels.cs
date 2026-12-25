using Jadded.Application.Common;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.AdminModeration;

public sealed record ModerationQueueItemDto(
    Guid Id,
    Guid SellerId,
    string SellerName,
    string SellerAccountType,
    bool SellerIsVerifiedMerchant,
    string Title,
    decimal PriceEgp,
    bool IsNegotiable,
    string Condition,
    string? DefectDescription,
    bool HasDelivery,
    string Status,
    string? ModerationNote,
    Guid CategoryId,
    string CategoryNameAr,
    string CategoryNameEn,
    Guid GovernorateId,
    string GovernorateNameAr,
    string GovernorateNameEn,
    Guid DistrictId,
    string DistrictNameAr,
    string DistrictNameEn,
    string? CoverPhotoUrl,
    DateTime CreatedAt,
    DateTime? ReviewEnteredAt,
    string? CoverThumbnailUrl = null);

public sealed record ModerationActionBody(string? Note = null);

internal static class ModerationQueueDataTableMap
{
    public static readonly DataTableFieldMap<Listing> Instance =
        new DataTableFieldMap<Listing>()
            .AddDateTime("createdAt", x => x.CreatedAt)
            .AddDateTime("reviewEnteredAt", x => x.ReviewEnteredAt ?? x.CreatedAt)
            .AddDecimal("priceEgp", x => x.PriceEgp)
            .AddString("title", x => x.Title, searchable: true)
            .AddString("status", x => x.Status)
            .AddString("condition", x => x.Condition)
            .AddGuid("categoryId", x => x.CategoryId)
            .AddGuid("governorateId", x => x.GovernorateId)
            .AddGuid("districtId", x => x.DistrictId)
            .AddGuid("sellerId", x => x.SellerId);
}
