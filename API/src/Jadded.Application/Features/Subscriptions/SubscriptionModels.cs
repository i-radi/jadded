namespace Jadded.Application.Features.Subscriptions;

public sealed record SubscriptionPlanDto(
    Guid Id,
    string Code,
    string NameAr,
    string NameEn,
    int? MaxActiveListings,
    int ListingDurationDays,
    decimal MonthlyPriceEgp,
    int PriorityWeight,
    int FeaturedBoostsPerMonth);

public sealed record LaunchPromoDto(bool Enabled, string? PlanCode, DateTime? EndsAt);

public sealed record SubscriptionPlansResponse(
    IReadOnlyList<SubscriptionPlanDto> Plans,
    LaunchPromoDto LaunchPromo,
    decimal SingleBoostPriceEgp);

public sealed record ManualPaymentOptionsDto(
    IReadOnlyList<string> Methods,
    string InstaPayAddress,
    string InstaPayBeneficiary,
    string VodafoneCashNumber,
    string ReviewSlaTextAr,
    string ReviewSlaTextEn);

public sealed record PaymentOptionsResponse(
    IReadOnlyList<string> OnlineProviders,
    ManualPaymentOptionsDto Manual);

public sealed record MySubscriptionPlanDto(
    string Code,
    string NameAr,
    string NameEn,
    int? MaxActiveListings,
    int ListingDurationDays,
    int PriorityWeight,
    int FeaturedBoostsPerMonth);

public sealed record PendingSubscriptionDto(
    Guid SubscriptionId,
    string PlanCode,
    string PaymentMethod,
    DateTime CreatedAt,
    string? ManualProofStatus,
    string? ManualProofNote);

public sealed record SubscriptionListingStatsDto(
    Guid Id,
    string Title,
    string Status,
    string? CoverPhotoUrl,
    int ViewCount,
    int PhoneClickCount,
    int WhatsAppClickCount,
    bool IsFeatured,
    DateTime? FeaturedUntil,
    DateTime? ExpiresAt,
    string? CoverThumbnailUrl = null);

public sealed record MySubscriptionResponse(
    MySubscriptionPlanDto Plan,
    string Source,
    Guid? SubscriptionId,
    DateTime? StartsAt,
    DateTime? EndsAt,
    int UsedSlots,
    int? MaxSlots,
    int? RemainingSlots,
    int BoostsRemaining,
    PendingSubscriptionDto? Pending,
    bool AnalyticsEnabled,
    IReadOnlyList<SubscriptionListingStatsDto> Listings);

public sealed record SubscriptionStatusDto(
    Guid Id,
    string PlanCode,
    string Status,
    string PaymentMethod,
    DateTime StartsAt,
    DateTime EndsAt);

public sealed record SubscriptionCheckoutBody(string? PlanCode, string? Provider);

public sealed record SubscriptionCheckoutResponse(Guid SubscriptionId, string Provider, string CheckoutUrl);

public sealed record PaymentWebhookAck(bool Received);

public sealed record PaymentProofScreenshotResponse(string StorageKey, string Url);

public sealed record SubmitManualPaymentProofBody(
    string? PlanCode,
    string? Method,
    string? ReferenceNumber,
    string? ScreenshotStorageKey,
    string? ScreenshotUrl);

public sealed record ManualPaymentProofResponse(Guid ProofId, Guid SubscriptionId, string Status, decimal AmountEgp);

public sealed record BoostListingResponse(Guid ListingId, bool IsFeatured, DateTime FeaturedUntil, int BoostsRemaining);
