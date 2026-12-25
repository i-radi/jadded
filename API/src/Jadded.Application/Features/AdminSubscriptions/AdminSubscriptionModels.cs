namespace Jadded.Application.Features.AdminSubscriptions;

public sealed record AdminSubscriptionPlanDto(
    Guid Id,
    string Code,
    string NameAr,
    string NameEn,
    int? MaxActiveListings,
    int ListingDurationDays,
    decimal MonthlyPriceEgp,
    int PriorityWeight,
    int FeaturedBoostsPerMonth,
    bool IsActive);

public sealed record UpdateSubscriptionPlanBody(
    string? NameAr,
    string? NameEn,
    int? MaxActiveListings,
    int ListingDurationDays,
    decimal MonthlyPriceEgp,
    int PriorityWeight,
    int FeaturedBoostsPerMonth,
    bool IsActive);

public sealed record FeatureFlagsDto(
    bool LaunchPromoEnabled,
    string? LaunchPromoPlanCode,
    DateTime? LaunchPromoEndsAt,
    decimal SingleBoostPriceEgp,
    bool RequireWhatsAppOtpOnFirstListing,
    bool PaidPlansEnabled,
    bool IndividualsOnlyDefault,
    int FreeLimitIndividual,
    int FreeLimitMerchant,
    int FreeDurationDays,
    string? MinVersionIos = null,
    string? MinVersionAndroid = null,
    string? StoreUrlIos = null,
    string? StoreUrlAndroid = null,
    int VideoMaxSeconds = 30,
    int VideoMaxMb = 25);

/// <summary>PUT body. The launch-mode fields are optional: an omitted one keeps its current value.</summary>
public sealed record UpdateFeatureFlagsBody(
    bool LaunchPromoEnabled,
    string? LaunchPromoPlanCode,
    DateTime? LaunchPromoEndsAt,
    decimal SingleBoostPriceEgp,
    bool RequireWhatsAppOtpOnFirstListing,
    bool? PaidPlansEnabled,
    bool? IndividualsOnlyDefault,
    int? FreeLimitIndividual,
    int? FreeLimitMerchant,
    int? FreeDurationDays,
    string? MinVersionIos = null,
    string? MinVersionAndroid = null,
    string? StoreUrlIos = null,
    string? StoreUrlAndroid = null,
    int? VideoMaxSeconds = null,
    int? VideoMaxMb = null);
