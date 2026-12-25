namespace Jadded.Application.Features.Listings;

public sealed record PublicListingSummaryDto(
    Guid Id,
    string Title,
    decimal PriceEgp,
    bool IsNegotiable,
    string Condition,
    bool HasDelivery,
    bool IsFeatured,
    Guid CategoryId,
    string CategoryNameAr,
    string CategoryNameEn,
    Guid GovernorateId,
    Guid DistrictId,
    string DistrictNameAr,
    string DistrictNameEn,
    string? CoverPhotoUrl,
    double? DistanceKm,
    string SellerAccountType,
    bool SellerIsVerifiedMerchant,
    bool IsFavorite,
    DateTime CreatedAt,
    string? CoverThumbnailUrl = null,
    bool HasVideo = false);

public sealed record PublicListingPhotoDto(
    Guid Id,
    string Url,
    int SortOrder,
    bool IsCover,
    string? ThumbnailUrl = null);

public sealed record PublicListingSellerDto(
    Guid Id,
    string DisplayName,
    string AccountType,
    string? ShowroomName,
    bool IsVerifiedMerchant,
    DateTime MemberSince,
    string? AvatarUrl);

/// <summary>Buyer-facing listing detail. It never carries the seller's phone number; see contact reveal.</summary>
public sealed record PublicListingDetailDto(
    Guid Id,
    string Title,
    string Description,
    decimal PriceEgp,
    bool IsNegotiable,
    string Condition,
    string? DefectDescription,
    bool HasDelivery,
    bool IsFeatured,
    string AttributesJson,
    Guid CategoryId,
    string CategoryNameAr,
    string CategoryNameEn,
    Guid GovernorateId,
    string GovernorateNameAr,
    string GovernorateNameEn,
    Guid DistrictId,
    string DistrictNameAr,
    string DistrictNameEn,
    List<PublicListingPhotoDto> Photos,
    PublicListingSellerDto Seller,
    int ViewCount,
    bool IsFavorite,
    bool IsOwner,
    DateTime CreatedAt,
    DateTime? ApprovedAt,
    bool IsSellerBlocked,
    bool HasVideo = false);

public static class ContactChannels
{
    public const string Phone = "phone";
    public const string WhatsApp = "whatsapp";

    public static bool IsValid(string? channel) =>
        string.Equals(channel, Phone, StringComparison.Ordinal)
        || string.Equals(channel, WhatsApp, StringComparison.Ordinal);
}

public sealed record RevealListingContactBody(string? Channel);

public sealed record ListingContactDto(
    string Channel,
    string PhoneNumber,
    string WhatsAppUrl);

public sealed record FavoriteStatusDto(
    Guid ListingId,
    bool IsFavorite);
