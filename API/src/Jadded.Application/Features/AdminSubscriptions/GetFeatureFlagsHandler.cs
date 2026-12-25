using MediatR;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Application.Features.Subscriptions;

namespace Jadded.Application.Features.AdminSubscriptions;

public sealed record GetFeatureFlagsRequest : IRequest<Response<FeatureFlagsDto>>;

public sealed class GetFeatureFlagsHandler(IAppSettingsStore settings)
    : ResponseHandler, IRequestHandler<GetFeatureFlagsRequest, Response<FeatureFlagsDto>>
{
    public async Task<Response<FeatureFlagsDto>> Handle(GetFeatureFlagsRequest request, CancellationToken cancellationToken) =>
        Success(await ReadAsync(settings, cancellationToken));

    internal static async Task<FeatureFlagsDto> ReadAsync(IAppSettingsStore settings, CancellationToken ct)
    {
        var launch = await LaunchSettings.ReadAsync(settings, ct);
        return new(
            await settings.GetBoolAsync(SubscriptionSettingKeys.LaunchPromoEnabled, false, ct),
            await settings.GetStringAsync(SubscriptionSettingKeys.LaunchPromoPlanCode, SubscriptionSettingKeys.DefaultLaunchPromoPlanCode, ct),
            await settings.GetUtcDateTimeAsync(SubscriptionSettingKeys.LaunchPromoEndsAt, ct),
            await settings.GetDecimalAsync(SubscriptionSettingKeys.SingleBoostPriceEgp, SubscriptionSettingKeys.DefaultSingleBoostPriceEgp, ct),
            await settings.GetBoolAsync(SubscriptionSettingKeys.RequireWhatsAppOtpOnFirstListing, false, ct),
            launch.PaidPlansEnabled,
            launch.IndividualsOnlyDefault,
            launch.FreeLimitIndividual,
            launch.FreeLimitMerchant,
            launch.FreeDurationDays,
            launch.MinVersionIos,
            launch.MinVersionAndroid,
            launch.StoreUrlIos,
            launch.StoreUrlAndroid,
            launch.VideoMaxSeconds,
            launch.VideoMaxMb);
    }
}
