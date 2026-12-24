using Jadded.Domain.Commons;

namespace Jadded.Domain.Subscriptions;

/// <summary>A seller's InstaPay / Vodafone Cash transfer receipt awaiting Admin review.</summary>
public sealed class ManualPaymentProof : BaseSoftDeleteAuditableEntity<Guid>
{
    public Guid UserId { get; set; }
    public Guid SubscriptionId { get; set; }
    public Guid PlanId { get; set; }
    public string Method { get; set; } = SubscriptionPaymentMethods.InstaPay;
    public decimal AmountEgp { get; set; }
    public string ReferenceNumber { get; set; } = string.Empty;
    public string ScreenshotStorageKey { get; set; } = string.Empty;
    public string ScreenshotUrl { get; set; } = string.Empty;
    public string Status { get; set; } = ManualPaymentProofStatuses.Pending;
    public string? AdminNote { get; set; }
    public Guid? ReviewedByAdminId { get; set; }
    public DateTime? ReviewedAt { get; set; }
}
