using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Logging;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.Subscriptions;

public sealed record SubscriptionActivationResult(bool Found, bool Activated, UserSubscription? Subscription);

public interface ISubscriptionActivator
{
    /// <summary>
    /// Activates a paid subscription. Safe to call repeatedly: an already Active subscription is left
    /// untouched. <paramref name="actorId"/> is the Admin who approved a manual proof, or empty for a webhook.
    /// </summary>
    Task<SubscriptionActivationResult> ActivateAsync(
        Guid subscriptionId,
        string? externalTransactionId,
        Guid actorId,
        CancellationToken cancellationToken);
}

/// <summary>
/// The one place a subscription becomes Active (payment webhook and Admin proof approval).
/// A different plan starts a fresh 30-day cycle now; the same plan extends from the current end date.
/// The previous Active subscription is cancelled, so a user never holds two.
/// </summary>
public sealed class SubscriptionActivator(
    IApplicationDBContext db,
    ISubscriptionNotificationDispatcher notifier,
    TimeProvider timeProvider) : ISubscriptionActivator
{
    public async Task<SubscriptionActivationResult> ActivateAsync(
        Guid subscriptionId,
        string? externalTransactionId,
        Guid actorId,
        CancellationToken cancellationToken)
    {
        var subscription = await db.UserSubscriptions.FirstOrDefaultAsync(s => s.Id == subscriptionId, cancellationToken);
        if (subscription is null)
        {
            return new SubscriptionActivationResult(false, false, null);
        }

        if (string.Equals(subscription.Status, SubscriptionStatuses.Active, StringComparison.Ordinal)
            || subscription.ActivatedAt is not null)
        {
            return new SubscriptionActivationResult(true, false, subscription);
        }

        var plan = await db.SubscriptionPlans
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == subscription.PlanId, cancellationToken);
        if (plan is null)
        {
            return new SubscriptionActivationResult(false, false, subscription);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var others = await db.UserSubscriptions
            .Where(s => s.UserId == subscription.UserId
                        && s.Id != subscription.Id
                        && s.Status == SubscriptionStatuses.Active)
            .ToListAsync(cancellationToken);

        var current = others
            .Where(s => s.StartsAt <= now && s.EndsAt > now)
            .OrderByDescending(s => s.EndsAt)
            .FirstOrDefault();

        var endsAt = current is not null && current.PlanId == subscription.PlanId
            ? current.EndsAt.AddDays(SubscriptionRules.CycleDays)
            : now.AddDays(SubscriptionRules.CycleDays);

        foreach (var other in others)
        {
            // Rows whose window already passed were only waiting for the daily job to mark them.
            other.Status = other.EndsAt > now ? SubscriptionStatuses.Cancelled : SubscriptionStatuses.Expired;
            other.UpdatedAt = now;
        }

        var previousStatus = subscription.Status;
        subscription.Status = SubscriptionStatuses.Active;
        subscription.StartsAt = now;
        subscription.EndsAt = endsAt;
        subscription.ActivatedAt = now;
        subscription.UpdatedAt = now;
        if (!string.IsNullOrWhiteSpace(externalTransactionId))
        {
            var trimmed = externalTransactionId.Trim();
            subscription.ExternalTransactionId = trimmed.Length > 128 ? trimmed[..128] : trimmed;
        }

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            Action = "SUBSCRIPTION_ACTIVATED",
            Target = $"subscription:{subscription.Id}",
            OldValue = previousStatus,
            NewValue = $"{SubscriptionStatuses.Active}|plan={plan.Code}|method={subscription.PaymentMethod}|amount={subscription.AmountEgp}",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        await notifier.NotifyActivatedAsync(
            subscription.UserId,
            subscription.Id,
            plan.NameAr,
            plan.NameEn,
            subscription.EndsAt,
            cancellationToken);

        return new SubscriptionActivationResult(true, true, subscription);
    }
}
