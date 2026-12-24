using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.Subscriptions;

/// <summary>Plan lookup shared by online checkout and manual proof submission.</summary>
internal static class SubscriptionPurchaseRules
{
    public static async Task<(SubscriptionPlan? Plan, Response<T>? Error)> FindPurchasablePlanAsync<T>(
        IApplicationDBContext db,
        ResponseHandler responses,
        string? planCode,
        CancellationToken cancellationToken)
    {
        var code = (planCode ?? string.Empty).Trim().ToLowerInvariant();
        var plan = code.Length == 0
            ? null
            : await db.SubscriptionPlans.AsNoTracking().FirstOrDefaultAsync(p => p.Code == code, cancellationToken);

        if (plan is null)
        {
            return (null, responses.NotFound<T>("Subscription plan not found.", ApiErrorCodes.PlanNotFound));
        }

        if (string.Equals(plan.Code, SubscriptionPlanCodes.Starter, StringComparison.Ordinal)
            || !plan.IsActive
            || plan.MonthlyPriceEgp <= 0)
        {
            return (null, responses.UnprocessableEntity<T>("This plan cannot be purchased.", ApiErrorCodes.PlanNotPurchasable));
        }

        return (plan, null);
    }
}
