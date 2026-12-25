using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Listings;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.Subscriptions;

public sealed record GetMySubscriptionRequest : IRequest<Response<MySubscriptionResponse>>;

public sealed class GetMySubscriptionHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IEffectivePlanResolver effectivePlans,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<GetMySubscriptionRequest, Response<MySubscriptionResponse>>
{
    public const int MaxListings = 100;
    public const int RejectedProofVisibleDays = 7;

    public async Task<Response<MySubscriptionResponse>> Handle(
        GetMySubscriptionRequest request,
        CancellationToken cancellationToken)
    {
        var userId = currentUser.Id;
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var plan = await effectivePlans.ResolveAsync(userId, cancellationToken);

        var usedSlots = await db.Listings
            .AsNoTracking()
            .CountAsync(ListingLifecycle.OccupiesSlot(userId, now), cancellationToken);

        var boostsRemaining = await SubscriptionBoosts.RemainingAsync(db, plan, cancellationToken);
        var analyticsEnabled = plan.AnalyticsEnabled;

        var rows = await db.Listings
            .AsNoTracking()
            .Where(l => l.SellerId == userId && ListingStatuses.QuotaConsuming.Contains(l.Status))
            .OrderByDescending(l => l.CreatedAt)
            .Take(MaxListings)
            .Select(l => new
            {
                l.Id,
                l.Title,
                l.Status,
                CoverPhotoUrl = db.ListingPhotos
                    .Where(p => p.ListingId == l.Id)
                    .OrderByDescending(p => p.IsCover)
                    .ThenBy(p => p.SortOrder)
                    .Select(p => p.Url)
                    .FirstOrDefault(),
                CoverThumbnailUrl = db.ListingPhotos
                    .Where(p => p.ListingId == l.Id)
                    .OrderByDescending(p => p.IsCover)
                    .ThenBy(p => p.SortOrder)
                    .Select(p => p.ThumbnailUrl)
                    .FirstOrDefault(),
                l.ViewCount,
                l.PhoneClickCount,
                l.WhatsAppClickCount,
                l.IsFeatured,
                l.FeaturedUntil,
                l.ExpiresAt,
            })
            .ToListAsync(cancellationToken);

        var listings = rows
            .Select(l =>
            {
                var featured = !plan.IsFreeLaunch && l.IsFeatured && l.FeaturedUntil is { } until && until > now;
                return new SubscriptionListingStatsDto(
                    l.Id,
                    l.Title,
                    l.Status,
                    l.CoverPhotoUrl,
                    analyticsEnabled ? l.ViewCount : 0,
                    analyticsEnabled ? l.PhoneClickCount : 0,
                    analyticsEnabled ? l.WhatsAppClickCount : 0,
                    featured,
                    featured ? l.FeaturedUntil : null,
                    l.ExpiresAt,
                    l.CoverThumbnailUrl);
            })
            .ToList();

        return Success(new MySubscriptionResponse(
            new MySubscriptionPlanDto(
                plan.Code,
                plan.NameAr,
                plan.NameEn,
                plan.MaxActiveListings,
                plan.ListingDurationDays,
                plan.PriorityWeight,
                plan.FeaturedBoostsPerMonth),
            plan.Source,
            plan.SubscriptionId,
            plan.StartsAt,
            plan.EndsAt,
            usedSlots,
            plan.MaxActiveListings,
            plan.MaxActiveListings is { } max ? Math.Max(0, max - usedSlots) : null,
            boostsRemaining,
            await FindPendingAsync(userId, now, cancellationToken),
            analyticsEnabled,
            listings));
    }

    private async Task<PendingSubscriptionDto?> FindPendingAsync(Guid userId, DateTime now, CancellationToken cancellationToken)
    {
        var rejectedSince = now.AddDays(-RejectedProofVisibleDays);

        var candidates = await db.UserSubscriptions
            .AsNoTracking()
            .Where(s => s.UserId == userId
                        && (s.Status == SubscriptionStatuses.PendingPayment
                            || db.ManualPaymentProofs.Any(p =>
                                p.SubscriptionId == s.Id
                                && p.Status == ManualPaymentProofStatuses.Rejected
                                && p.ReviewedAt >= rejectedSince)))
            .OrderByDescending(s => s.CreatedAt)
            .Take(1)
            .Select(s => new
            {
                s.Id,
                s.PaymentMethod,
                s.CreatedAt,
                PlanCode = db.SubscriptionPlans.IgnoreQueryFilters().Where(p => p.Id == s.PlanId).Select(p => p.Code).FirstOrDefault(),
            })
            .ToListAsync(cancellationToken);

        if (candidates.Count == 0)
        {
            return null;
        }

        var pending = candidates[0];
        var proof = await db.ManualPaymentProofs
            .AsNoTracking()
            .Where(p => p.SubscriptionId == pending.Id)
            .OrderByDescending(p => p.CreatedAt)
            .Select(p => new { p.Status, p.AdminNote })
            .FirstOrDefaultAsync(cancellationToken);

        return new PendingSubscriptionDto(
            pending.Id,
            pending.PlanCode ?? string.Empty,
            pending.PaymentMethod,
            pending.CreatedAt,
            proof?.Status,
            proof?.AdminNote);
    }
}

internal static class SubscriptionBoosts
{
    /// <summary>Boosts need a real Active subscription; the Launch Promo grants none.</summary>
    public static async Task<int> RemainingAsync(IApplicationDBContext db, EffectivePlan plan, CancellationToken cancellationToken)
    {
        if (!plan.HasActiveSubscription || plan.SubscriptionId is not { } subscriptionId || plan.FeaturedBoostsPerMonth <= 0)
        {
            return 0;
        }

        var used = await db.ListingBoosts.AsNoTracking().CountAsync(b => b.SubscriptionId == subscriptionId, cancellationToken);
        return Math.Max(0, plan.FeaturedBoostsPerMonth - used);
    }
}
