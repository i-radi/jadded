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
}
