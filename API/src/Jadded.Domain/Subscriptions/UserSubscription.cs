using Jadded.Domain.Commons;

namespace Jadded.Domain.Subscriptions;

public sealed class UserSubscription : BaseSoftDeleteAuditableEntity<Guid>
{
    public Guid UserId { get; set; }
    public Guid PlanId { get; set; }
    public string Status { get; set; } = SubscriptionStatuses.PendingPayment;
    public DateTime StartsAt { get; set; }
    public DateTime EndsAt { get; set; }
    public string PaymentMethod { get; set; } = SubscriptionPaymentMethods.Free;
    public string? ExternalTransactionId { get; set; }

    /// <summary>Price charged for this cycle, fixed server-side when the purchase starts.</summary>
    public decimal AmountEgp { get; set; }
    public DateTime? ActivatedAt { get; set; }
    public DateTime? ExpiryReminderSentAt { get; set; }
    public DateTime? ExpiredNotifiedAt { get; set; }
}
