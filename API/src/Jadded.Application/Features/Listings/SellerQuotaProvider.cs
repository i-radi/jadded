using Jadded.Application.Features.Subscriptions;

namespace Jadded.Application.Features.Listings;

/// <summary><see cref="MaxActiveListings"/> is null when the seller's plan allows unlimited listings.</summary>
public sealed record SellerQuota(string PlanCode, int? MaxActiveListings, int ListingDurationDays)
{
    public bool IsReached(int quotaConsumingListings) =>
        MaxActiveListings is { } max && quotaConsumingListings >= max;
}

public interface ISellerQuotaProvider
{
    Task<SellerQuota> GetQuotaAsync(Guid sellerId, CancellationToken ct);
}

/// <summary>Quota and listing duration come from the seller's effective plan.</summary>
public sealed class DefaultSellerQuotaProvider(IEffectivePlanResolver effectivePlans) : ISellerQuotaProvider
{
    public async Task<SellerQuota> GetQuotaAsync(Guid sellerId, CancellationToken ct)
    {
        var plan = await effectivePlans.ResolveAsync(sellerId, ct);
        return new SellerQuota(plan.Code, plan.MaxActiveListings, plan.ListingDurationDays);
    }
}
