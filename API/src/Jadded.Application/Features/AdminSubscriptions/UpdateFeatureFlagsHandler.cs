using System.Globalization;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.AdminSubscriptions;

public sealed record UpdateFeatureFlagsRequest(
    bool LaunchPromoEnabled,
    string? LaunchPromoPlanCode,
    DateTime? LaunchPromoEndsAt,
    decimal SingleBoostPriceEgp,
    bool RequireWhatsAppOtpOnFirstListing,
    bool? PaidPlansEnabled = null,
    bool? IndividualsOnlyDefault = null,
    int? FreeLimitIndividual = null,
    int? FreeLimitMerchant = null,
    int? FreeDurationDays = null) : IRequest<Response<FeatureFlagsDto>>;

public sealed class UpdateFeatureFlagsHandler(
    IApplicationDBContext db,
    IAppSettingsStore settings,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UpdateFeatureFlagsRequest, Response<FeatureFlagsDto>>
{
    public async Task<Response<FeatureFlagsDto>> Handle(UpdateFeatureFlagsRequest request, CancellationToken cancellationToken)
    {
        if (request.SingleBoostPriceEgp is < 0 or > UpdateSubscriptionPlanHandler.MaxPriceEgp)
        {
            return UnprocessableEntity<FeatureFlagsDto>("SingleBoostPriceEgp must be 0 or more.", ApiErrorCodes.ValidationError);
        }

        if (request.FreeLimitIndividual is < LaunchSettings.MinFreeLimit or > LaunchSettings.MaxFreeLimit
            || request.FreeLimitMerchant is < LaunchSettings.MinFreeLimit or > LaunchSettings.MaxFreeLimit)
        {
            return UnprocessableEntity<FeatureFlagsDto>(
                $"Free listing limits must be between {LaunchSettings.MinFreeLimit} and {LaunchSettings.MaxFreeLimit}.",
                ApiErrorCodes.ValidationError);
        }

        if (request.FreeDurationDays is < LaunchSettings.MinFreeDurationDays or > LaunchSettings.MaxFreeDurationDays)
        {
            return UnprocessableEntity<FeatureFlagsDto>(
                $"FreeDurationDays must be between {LaunchSettings.MinFreeDurationDays} and {LaunchSettings.MaxFreeDurationDays}.",
                ApiErrorCodes.ValidationError);
        }

        var before = await GetFeatureFlagsHandler.ReadAsync(settings, cancellationToken);
        var planCode = string.IsNullOrWhiteSpace(request.LaunchPromoPlanCode)
            ? before.LaunchPromoPlanCode ?? SubscriptionSettingKeys.DefaultLaunchPromoPlanCode
            : request.LaunchPromoPlanCode.Trim().ToLowerInvariant();

        if (!SubscriptionPlanCodes.All.Contains(planCode))
        {
            return UnprocessableEntity<FeatureFlagsDto>("LaunchPromoPlanCode is not a known plan.", ApiErrorCodes.ValidationError);
        }

        if (request.LaunchPromoEnabled)
        {
            var promoPlanUsable = planCode != SubscriptionPlanCodes.Starter
                && await db.SubscriptionPlans.AsNoTracking().AnyAsync(p => p.Code == planCode && p.IsActive, cancellationToken);
            if (!promoPlanUsable)
            {
                return UnprocessableEntity<FeatureFlagsDto>(
                    "The Launch Promo needs an active paid plan (not starter).",
                    ApiErrorCodes.ValidationError);
            }
        }

        DateTime? endsAt = request.LaunchPromoEndsAt is { } raw
            ? (raw.Kind == DateTimeKind.Unspecified ? DateTime.SpecifyKind(raw, DateTimeKind.Utc) : raw.ToUniversalTime())
            : null;

        await settings.SetValueAsync(SubscriptionSettingKeys.LaunchPromoEnabled, request.LaunchPromoEnabled, cancellationToken);
        await settings.SetValueAsync(SubscriptionSettingKeys.LaunchPromoPlanCode, planCode, cancellationToken);
        await settings.SetValueAsync(
            SubscriptionSettingKeys.LaunchPromoEndsAt,
            endsAt?.ToString("O", CultureInfo.InvariantCulture),
            cancellationToken);
        await settings.SetValueAsync(SubscriptionSettingKeys.SingleBoostPriceEgp, request.SingleBoostPriceEgp, cancellationToken);
        await settings.SetValueAsync(SubscriptionSettingKeys.RequireWhatsAppOtpOnFirstListing, request.RequireWhatsAppOtpOnFirstListing, cancellationToken);

        var paidPlansEnabled = request.PaidPlansEnabled ?? before.PaidPlansEnabled;
        var individualsOnlyDefault = request.IndividualsOnlyDefault ?? before.IndividualsOnlyDefault;
        var freeLimitIndividual = request.FreeLimitIndividual ?? before.FreeLimitIndividual;
        var freeLimitMerchant = request.FreeLimitMerchant ?? before.FreeLimitMerchant;
        var freeDurationDays = request.FreeDurationDays ?? before.FreeDurationDays;

        await settings.SetValueAsync(LaunchSettings.PaidPlansEnabledKey, paidPlansEnabled, cancellationToken);
        await settings.SetValueAsync(LaunchSettings.IndividualsOnlyDefaultKey, individualsOnlyDefault, cancellationToken);
        await settings.SetValueAsync(LaunchSettings.FreeLimitIndividualKey, freeLimitIndividual, cancellationToken);
        await settings.SetValueAsync(LaunchSettings.FreeLimitMerchantKey, freeLimitMerchant, cancellationToken);
        await settings.SetValueAsync(LaunchSettings.FreeDurationDaysKey, freeDurationDays, cancellationToken);

        var after = new FeatureFlagsDto(
            request.LaunchPromoEnabled,
            planCode,
            endsAt,
            request.SingleBoostPriceEgp,
            request.RequireWhatsAppOtpOnFirstListing,
            paidPlansEnabled,
            individualsOnlyDefault,
            freeLimitIndividual,
            freeLimitMerchant,
            freeDurationDays);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "FEATURE_FLAGS_UPDATED",
            Target = "app-settings:FeatureFlags",
            OldValue = Describe(before),
            NewValue = Describe(after),
            CreatedAt = now,
            UpdatedAt = now,
        });
        await db.SaveChangesAsync(cancellationToken);

        return Success(after);
    }

    private static string Describe(FeatureFlagsDto f) =>
        FormattableString.Invariant(
            $"promo={f.LaunchPromoEnabled}|plan={f.LaunchPromoPlanCode}|ends={f.LaunchPromoEndsAt:O}|boostPrice={f.SingleBoostPriceEgp}|whatsappOtp={f.RequireWhatsAppOtpOnFirstListing}|paidPlans={f.PaidPlansEnabled}|individualsOnly={f.IndividualsOnlyDefault}|freeIndividual={f.FreeLimitIndividual}|freeMerchant={f.FreeLimitMerchant}|freeDays={f.FreeDurationDays}");
}
