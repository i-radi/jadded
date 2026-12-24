using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Logging;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.Subscriptions;

public sealed record SubscriptionLifecycleResult(int Expired, int Reminded);

/// <summary>
/// Daily housekeeping: marks ended subscriptions Expired and reminds sellers 3 days before the end.
/// Entitlement never waits for this job (it is computed from the time window); the job only keeps the
/// stored status tidy and sends each notification once.
/// </summary>
public static class SubscriptionLifecycleProcessor
{
    public const int BatchSize = 500;

    public static async Task<SubscriptionLifecycleResult> RunAsync(
        IApplicationDBContext db,
        ISubscriptionNotificationDispatcher notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(notifier);
        ArgumentNullException.ThrowIfNull(clock);

        var now = clock.GetUtcNow().UtcDateTime;
        var plans = await db.SubscriptionPlans
            .IgnoreQueryFilters()
            .AsNoTracking()
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        var ended = await db.UserSubscriptions
            .Where(s => s.Status == SubscriptionStatuses.Active && s.EndsAt <= now)
            .OrderBy(s => s.EndsAt)
            .Take(BatchSize)
            .ToListAsync(cancellationToken);

        var toNotifyExpired = new List<UserSubscription>();
        foreach (var subscription in ended)
        {
            subscription.Status = SubscriptionStatuses.Expired;
            subscription.UpdatedAt = now;
            if (subscription.ExpiredNotifiedAt is null)
            {
                subscription.ExpiredNotifiedAt = now;
                toNotifyExpired.Add(subscription);
            }

            db.AuditLogs.Add(new AuditLogRecord
            {
                Id = Guid.NewGuid(),
                ActorId = Guid.Empty,
                Action = "SUBSCRIPTION_EXPIRED",
                Target = $"subscription:{subscription.Id}",
                OldValue = SubscriptionStatuses.Active,
                NewValue = SubscriptionStatuses.Expired,
                CreatedAt = now,
                UpdatedAt = now,
            });
        }

        var reminderHorizon = now.AddDays(SubscriptionRules.ExpiryReminderDays);
        var endingSoon = await db.UserSubscriptions
            .Where(s => s.Status == SubscriptionStatuses.Active
                        && s.EndsAt > now
                        && s.EndsAt <= reminderHorizon
                        && s.ExpiryReminderSentAt == null
                        && s.PaymentMethod != SubscriptionPaymentMethods.Free)
            .OrderBy(s => s.EndsAt)
            .Take(BatchSize)
            .ToListAsync(cancellationToken);

        foreach (var subscription in endingSoon)
        {
            subscription.ExpiryReminderSentAt = now;
            subscription.UpdatedAt = now;
        }

        // Stamp first, notify after: a crash can lose one notification but never sends it twice.
        await db.SaveChangesAsync(cancellationToken);

        foreach (var subscription in toNotifyExpired)
        {
            var (nameAr, nameEn) = PlanNames(plans, subscription.PlanId);
            await notifier.NotifyExpiredAsync(subscription.UserId, subscription.Id, nameAr, nameEn, cancellationToken);
        }

        foreach (var subscription in endingSoon)
        {
            var (nameAr, nameEn) = PlanNames(plans, subscription.PlanId);
            await notifier.NotifyExpiringAsync(subscription.UserId, subscription.Id, nameAr, nameEn, subscription.EndsAt, cancellationToken);
        }

        return new SubscriptionLifecycleResult(ended.Count, endingSoon.Count);
    }

    private static (string NameAr, string NameEn) PlanNames(Dictionary<Guid, SubscriptionPlan> plans, Guid planId) =>
        plans.TryGetValue(planId, out var plan) ? (plan.NameAr, plan.NameEn) : (string.Empty, string.Empty);
}
