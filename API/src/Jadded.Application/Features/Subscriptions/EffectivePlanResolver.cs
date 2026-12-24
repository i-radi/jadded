using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Domain.Subscriptions;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Subscriptions;

/// <summary>
/// The plan a seller is entitled to right now. <see cref="Source"/> says why:
/// a paid subscription inside its time window, the Launch Promo, or the free starter plan.
/// While paid plans are disabled (STORY-055) everyone is on <see cref="FreeLaunchCode"/>.
/// </summary>
public sealed record EffectivePlan(
    string Code,
    string NameAr,
    string NameEn,
    int? MaxActiveListings,
    int ListingDurationDays,
    int PriorityWeight,
    int FeaturedBoostsPerMonth,
    string Source,
    Guid? SubscriptionId,
    DateTime? StartsAt,
    DateTime? EndsAt)
{
    public const string FreeLaunchCode = "free";

    public bool IsFreeLaunch => string.Equals(Code, FreeLaunchCode, StringComparison.Ordinal);
    public bool AnalyticsEnabled => !IsFreeLaunch && !string.Equals(Code, SubscriptionPlanCodes.Starter, StringComparison.Ordinal);
    public bool HasActiveSubscription => string.Equals(Source, EffectivePlanSources.Subscription, StringComparison.Ordinal);
}

public sealed record LaunchPromoState(bool Enabled, string PlanCode, DateTime? EndsAt)
{
    public bool IsRunning(DateTime now) => Enabled && (EndsAt is null || EndsAt > now);
}

public interface IEffectivePlanResolver
{
    Task<EffectivePlan> ResolveAsync(Guid userId, CancellationToken ct);
    Task<LaunchPromoState> GetLaunchPromoAsync(CancellationToken ct);
}

/// <summary>
/// Entitlement is always computed from the subscription's time window
/// (<c>Active</c> and <c>StartsAt &lt;= now &lt; EndsAt</c>), never from a background job having run.
/// The free base (limit by account type, free duration) applies to everyone: alone while paid plans are
/// disabled, and as a floor under any plan while they are enabled. An unexpired Admin override replaces the limit.
/// </summary>
public sealed class EffectivePlanResolver(
    IApplicationDBContext db,
    IAppSettingsStore settings,
    TimeProvider timeProvider) : IEffectivePlanResolver
{
    public async Task<EffectivePlan> ResolveAsync(Guid userId, CancellationToken ct)
    {
        var free = await LaunchSettings.ReadAsync(settings, ct);
        var user = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.AccountType, u.ListingLimitOverride, u.ListingLimitOverrideUntil })
            .FirstOrDefaultAsync(ct);

        // An Admin override wins over account type, plans and promo, and may be lower than any of them.
        var overrideLimit = user?.ListingLimitOverrideUntil > timeProvider.GetUtcNow().UtcDateTime
            ? user.ListingLimitOverride
            : null;
        var freeLimit = string.Equals(user?.AccountType, UserAccountTypes.Merchant, StringComparison.Ordinal)
            ? free.FreeLimitMerchant
            : free.FreeLimitIndividual;

        if (!free.PaidPlansEnabled)
        {
            return new EffectivePlan(
                EffectivePlan.FreeLaunchCode,
                "مجاني",
                "Free",
                overrideLimit ?? freeLimit,
                free.FreeDurationDays,
                0,
                0,
                EffectivePlanSources.Free,
                null,
                null,
                null);
        }

        var plan = await ResolvePlanAsync(userId, ct);
        return plan with
        {
            MaxActiveListings = overrideLimit ?? (plan.MaxActiveListings is { } max ? Math.Max(max, freeLimit) : null),
            ListingDurationDays = Math.Max(plan.ListingDurationDays, free.FreeDurationDays),
        };
    }

    private async Task<EffectivePlan> ResolvePlanAsync(Guid userId, CancellationToken ct)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var active = await db.UserSubscriptions
            .AsNoTracking()
            .Where(s => s.UserId == userId
                        && s.Status == SubscriptionStatuses.Active
                        && s.StartsAt <= now
                        && s.EndsAt > now)
            .OrderByDescending(s => s.EndsAt)
            .Join(db.SubscriptionPlans.AsNoTracking(), s => s.PlanId, p => p.Id, (s, p) => new { Subscription = s, Plan = p })
            .FirstOrDefaultAsync(ct);

        if (active is not null)
        {
            return FromPlan(
                active.Plan,
                EffectivePlanSources.Subscription,
                active.Subscription.Id,
                active.Subscription.StartsAt,
                active.Subscription.EndsAt);
        }

        var promo = await GetLaunchPromoAsync(ct);
        if (promo.IsRunning(now))
        {
            var promoPlan = await db.SubscriptionPlans
                .AsNoTracking()
                .FirstOrDefaultAsync(p => p.Code == promo.PlanCode && p.IsActive, ct);
            if (promoPlan is not null)
            {
                return FromPlan(promoPlan, EffectivePlanSources.LaunchPromo, null, null, promo.EndsAt);
            }
        }

        var starter = await db.SubscriptionPlans
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Code == SubscriptionPlanCodes.Starter, ct);
        if (starter is not null)
        {
            return FromPlan(starter, EffectivePlanSources.Free, null, null, null);
        }

        // The starter row is seeded by migration 0010; these settings only cover a database without it.
        var maxActive = await settings.GetPositiveIntAsync(SubscriptionSettingKeys.DefaultMaxActiveListings, 1, ct);
        var durationDays = await settings.GetPositiveIntAsync(SubscriptionSettingKeys.DefaultListingDurationDays, 30, ct);
        return new EffectivePlan(
            SubscriptionPlanCodes.Starter,
            "بداية",
            "Starter",
            maxActive,
            durationDays,
            0,
            0,
            EffectivePlanSources.Free,
            null,
            null,
            null);
    }

    public async Task<LaunchPromoState> GetLaunchPromoAsync(CancellationToken ct)
    {
        var enabled = await settings.GetBoolAsync(SubscriptionSettingKeys.LaunchPromoEnabled, false, ct);
        var planCode = await settings.GetStringAsync(
            SubscriptionSettingKeys.LaunchPromoPlanCode,
            SubscriptionSettingKeys.DefaultLaunchPromoPlanCode,
            ct);
        var endsAt = await settings.GetUtcDateTimeAsync(SubscriptionSettingKeys.LaunchPromoEndsAt, ct);
        return new LaunchPromoState(enabled, planCode.Trim(), endsAt);
    }

    private static EffectivePlan FromPlan(SubscriptionPlan plan, string source, Guid? subscriptionId, DateTime? startsAt, DateTime? endsAt) =>
        new(
            plan.Code,
            plan.NameAr,
            plan.NameEn,
            plan.MaxActiveListings,
            plan.ListingDurationDays,
            plan.PriorityWeight,
            plan.FeaturedBoostsPerMonth,
            source,
            subscriptionId,
            startsAt,
            endsAt);
}
