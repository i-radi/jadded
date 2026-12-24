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
    bool RequireWhatsAppOtpOnFirstListing);
