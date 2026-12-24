using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.Listings;

public sealed record BoostListingRequest(Guid ListingId)
    : IRequest<Response<BoostListingResponse>>, ITransactionalRequest, IDistributedLockRequest
{
    public string GetLockKey(ICurrentUser currentUser) => $"listing-boost:{currentUser.Id:N}";
}

/// <summary>Spends one of the plan's monthly boosts to feature a listing for 7 days.</summary>
public sealed class BoostListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IEffectivePlanResolver effectivePlans,
    IAppSettingsStore settings,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<BoostListingRequest, Response<BoostListingResponse>>
{
    public async Task<Response<BoostListingResponse>> Handle(BoostListingRequest request, CancellationToken cancellationToken)
    {
        if (await PaidPlansGuard.RequireEnabledAsync<BoostListingResponse>(this, settings, cancellationToken) is { } disabled)
        {
            return disabled;
        }

        var listing = await db.Listings.FirstOrDefaultAsync(l => l.Id == request.ListingId, cancellationToken);
        if (listing is null)
        {
            return NotFound<BoostListingResponse>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        if (listing.SellerId != currentUser.Id)
        {
            return Forbidden<BoostListingResponse>("You can only boost your own listings.", ApiErrorCodes.ListingForbidden);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (!string.Equals(listing.Status, ListingStatuses.Approved, StringComparison.Ordinal)
            || (listing.ExpiresAt is { } expiresAt && expiresAt <= now))
        {
            return Conflict<BoostListingResponse>("Only a published listing can be boosted.", ApiErrorCodes.ListingNotBoostable);
        }

        if (listing.IsFeatured && listing.FeaturedUntil is { } featuredUntil && featuredUntil > now)
        {
            return Conflict<BoostListingResponse>("This listing is already featured.", ApiErrorCodes.ListingAlreadyBoosted);
        }

        var plan = await effectivePlans.ResolveAsync(currentUser.Id, cancellationToken);
        var remaining = await SubscriptionBoosts.RemainingAsync(db, plan, cancellationToken);
        if (remaining <= 0 || plan.SubscriptionId is not { } subscriptionId)
        {
            return Forbidden<BoostListingResponse>(
                "Your plan has no featured boosts left for this cycle.",
                ApiErrorCodes.BoostNotAvailable);
        }

        var until = now.AddDays(SubscriptionRules.BoostDays);
        listing.IsFeatured = true;
        listing.FeaturedUntil = until;
        listing.UpdatedAt = now;

        db.ListingBoosts.Add(new ListingBoost
        {
            Id = Guid.NewGuid(),
            ListingId = listing.Id,
            UserId = currentUser.Id,
            SubscriptionId = subscriptionId,
            StartsAt = now,
            EndsAt = until,
            CreatedAt = now,
            UpdatedAt = now,
        });
        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "LISTING_BOOSTED",
            Target = $"listing:{listing.Id}",
            NewValue = $"featuredUntil={until:O}|subscription={subscriptionId}",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        return Success(new BoostListingResponse(listing.Id, true, until, remaining - 1));
    }
}
