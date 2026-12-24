using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Subscriptions;

public sealed record ListSubscriptionPlansRequest : IRequest<Response<SubscriptionPlansResponse>>;

public sealed class ListSubscriptionPlansHandler(
    IApplicationDBContext db,
    IEffectivePlanResolver effectivePlans,
    IAppSettingsStore settings,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ListSubscriptionPlansRequest, Response<SubscriptionPlansResponse>>
{
    public async Task<Response<SubscriptionPlansResponse>> Handle(
        ListSubscriptionPlansRequest request,
        CancellationToken cancellationToken)
    {
        var plans = await db.SubscriptionPlans
            .AsNoTracking()
            .Where(p => p.IsActive)
            .OrderBy(p => p.MonthlyPriceEgp)
            .ThenBy(p => p.PriorityWeight)
            .Select(p => new SubscriptionPlanDto(
                p.Id,
                p.Code,
                p.NameAr,
                p.NameEn,
                p.MaxActiveListings,
                p.ListingDurationDays,
                p.MonthlyPriceEgp,
                p.PriorityWeight,
                p.FeaturedBoostsPerMonth))
            .ToListAsync(cancellationToken);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var promo = await effectivePlans.GetLaunchPromoAsync(cancellationToken);

        // "enabled" means a seller actually benefits right now: switched on, not past its end date,
        // and pointing at a plan that is still offered.
        var promoRunning = promo.IsRunning(now) && plans.Any(p => p.Code == promo.PlanCode);
        var boostPrice = await settings.GetDecimalAsync(
            SubscriptionSettingKeys.SingleBoostPriceEgp,
            SubscriptionSettingKeys.DefaultSingleBoostPriceEgp,
            cancellationToken);

        return Success(new SubscriptionPlansResponse(
            plans,
            new LaunchPromoDto(promoRunning, promoRunning ? promo.PlanCode : null, promoRunning ? promo.EndsAt : null),
            boostPrice));
    }
}
