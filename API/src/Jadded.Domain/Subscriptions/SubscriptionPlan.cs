using Jadded.Domain.Commons;

namespace Jadded.Domain.Subscriptions;

public sealed class SubscriptionPlan : BaseSoftDeleteAuditableEntity<Guid>
{
    public string Code { get; set; } = SubscriptionPlanCodes.Starter;
    public string NameAr { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;

    /// <summary>Null means unlimited active listings.</summary>
    public int? MaxActiveListings { get; set; }
    public int ListingDurationDays { get; set; } = 30;
    public decimal MonthlyPriceEgp { get; set; }
    public int PriorityWeight { get; set; }
    public int FeaturedBoostsPerMonth { get; set; }
    public bool IsActive { get; set; } = true;
}
