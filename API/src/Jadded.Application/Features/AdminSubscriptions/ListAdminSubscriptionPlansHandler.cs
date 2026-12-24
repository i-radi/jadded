using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.AdminSubscriptions;

public sealed record ListAdminSubscriptionPlansRequest : IRequest<Response<IReadOnlyList<AdminSubscriptionPlanDto>>>;

public sealed class ListAdminSubscriptionPlansHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<ListAdminSubscriptionPlansRequest, Response<IReadOnlyList<AdminSubscriptionPlanDto>>>
{
    public async Task<Response<IReadOnlyList<AdminSubscriptionPlanDto>>> Handle(
        ListAdminSubscriptionPlansRequest request,
        CancellationToken cancellationToken)
    {
        var plans = await db.SubscriptionPlans
            .AsNoTracking()
            .OrderBy(p => p.MonthlyPriceEgp)
            .ThenBy(p => p.PriorityWeight)
            .ToListAsync(cancellationToken);

        return Success<IReadOnlyList<AdminSubscriptionPlanDto>>(plans.Select(ToDto).ToList());
    }

    internal static AdminSubscriptionPlanDto ToDto(SubscriptionPlan p) =>
        new(
            p.Id,
            p.Code,
            p.NameAr,
            p.NameEn,
            p.MaxActiveListings,
            p.ListingDurationDays,
            p.MonthlyPriceEgp,
            p.PriorityWeight,
            p.FeaturedBoostsPerMonth,
            p.IsActive);
}
