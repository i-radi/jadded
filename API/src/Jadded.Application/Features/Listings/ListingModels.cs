using System.Text.Json.Serialization;

namespace Jadded.Application.Features.Listings;

public sealed record ListingPhotoInput(
    string StorageKey,
    string Url,
    string ContentType,
    long SizeBytes,
    bool IsCover);

public sealed record CreateListingBody(
    Guid CategoryId,
    Guid DistrictId,
    string Title,
    string Description,
    decimal PriceEgp,
    bool IsNegotiable,
    string Condition,
    string? DefectDescription,
    bool HasDelivery,
    string AttributesJson,
    List<ListingPhotoInput> Photos,
    Guid? VideoId = null);

public sealed record UpdateListingBody(
    Guid CategoryId,
    Guid DistrictId,
    string Title,
    string Description,
    decimal PriceEgp,
    bool IsNegotiable,
    string Condition,
    string? DefectDescription,
    bool HasDelivery,
    string AttributesJson,
    List<ListingPhotoInput> Photos)
{
    private readonly Guid? _videoId;

    /// <summary>Left out = keep the current video, <c>null</c> = remove it, an id = replace it.</summary>
    public Guid? VideoId
    {
        get => _videoId;
        init
        {
            _videoId = value;
            ChangesVideo = true;
        }
    }

    [JsonIgnore]
    public bool ChangesVideo { get; private init; }
}

public sealed record ListingPhotoDto(
    Guid Id,
    string StorageKey,
    string Url,
    int SortOrder,
    bool IsCover,
    string ContentType,
    long SizeBytes,
    string? ThumbnailUrl = null);

public sealed record SellerListingSummaryDto(
    Guid Id,
    string Title,
    decimal PriceEgp,
    bool IsNegotiable,
    string Condition,
    string Status,
    string? ModerationNote,

    // Seller-facing only: who rejected it (moderation, takedown, reports, ban). Never on public DTOs.
    string? RejectionSource,
    Guid CategoryId,
    string CategoryNameAr,
    string CategoryNameEn,
    Guid GovernorateId,
    Guid DistrictId,
    string DistrictNameAr,
    string DistrictNameEn,
    string? CoverPhotoUrl,
    DateTime? ApprovedAt,
    DateTime? ExpiresAt,
    DateTime? SoldAt,
    DateTime CreatedAt,

    // True only while a boost is running; FeaturedUntil is null otherwise.
    bool IsFeatured,
    DateTime? FeaturedUntil,
    bool CanRenew,
    bool CanReactivate,
    bool CanResubmit,
    string? CoverThumbnailUrl = null);

public record ListingDetailDto(
    Guid Id,
    Guid SellerId,
    string SellerName,
    string? SellerPhoneNumber,
    string SellerAccountType,
    string? SellerShowroomName,
    bool SellerIsVerifiedMerchant,
    Guid CategoryId,
    string CategoryNameAr,
    string CategoryNameEn,
    Guid GovernorateId,
    string GovernorateNameAr,
    string GovernorateNameEn,
    Guid DistrictId,
    string DistrictNameAr,
    string DistrictNameEn,
    string Title,
    string Description,
    decimal PriceEgp,
    bool IsNegotiable,
    string Condition,
    string? DefectDescription,
    bool HasDelivery,
    bool IsFeatured,
    string AttributesJson,
    string Status,
    string? ModerationNote,
    string? RejectionSource,
    DateTime? ApprovedAt,
    DateTime? ExpiresAt,
    DateTime? SoldAt,
    DateTime CreatedAt,
    List<ListingPhotoDto> Photos,
    bool CanRenew,
    bool CanReactivate,
    bool CanResubmit)
{
    public bool HasVideo { get; init; }

    /// <summary>The Admin's reason when only the video was removed; cleared when a new one is attached.</summary>
    public string? VideoRemovedReason { get; init; }

    public decimal? VideoDurationSeconds { get; init; }
    public long? VideoSizeBytes { get; init; }
}

public sealed record SellerQuotaStatusDto(
    string PlanCode,

    // Null on an unlimited plan, for both the limit and the remaining slots.
    int? MaxActiveListings,
    int ActiveListingsCount,
    int? RemainingSlots,
    int ListingDurationDays);
