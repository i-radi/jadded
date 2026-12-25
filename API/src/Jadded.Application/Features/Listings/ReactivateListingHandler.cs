using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.Listings;

public sealed record ReactivateListingRequest(Guid Id)
    : IRequest<Response<ListingDetailDto>>, ITransactionalRequest, IDistributedLockRequest
{
    public string GetLockKey(ICurrentUser currentUser) => ListingSlots.LockKey(currentUser.Id);
}

/// <summary>Undoes a mistaken "sold" within the reactivation window.</summary>
public sealed class ReactivateListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    ISellerQuotaProvider quotaProvider,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ReactivateListingRequest, Response<ListingDetailDto>>
{
    public async Task<Response<ListingDetailDto>> Handle(ReactivateListingRequest request, CancellationToken cancellationToken)
    {
        var listing = await db.Listings.FirstOrDefaultAsync(l => l.Id == request.Id, cancellationToken);
        if (listing is null)
        {
            return NotFound<ListingDetailDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        if (listing.SellerId != currentUser.Id)
        {
            return Forbidden<ListingDetailDto>("You do not have permission to reactivate this listing.", ApiErrorCodes.ListingForbidden);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (!ListingLifecycle.CanReactivate(listing.Status, listing.SoldAt, now))
        {
            return Conflict<ListingDetailDto>(
                $"Only listings sold in the last {ListingLifecycle.ReactivateWindowDays} days can be reactivated.",
                ApiErrorCodes.ListingNotReactivatable);
        }

        if (await ListingSlots.RequireFreeSlotAsync<ListingDetailDto>(
                this, db, quotaProvider, currentUser.Id, now, cancellationToken) is { } noSlot)
        {
            return noSlot;
        }

        if (listing.ExpiresAt is null || listing.ExpiresAt <= now)
        {
            var quota = await quotaProvider.GetQuotaAsync(currentUser.Id, cancellationToken);
            listing.ExpiresAt = now.AddDays(quota.ListingDurationDays);
            listing.ExpiryReminderSentAt = null;
        }

        listing.Status = ListingStatuses.Approved;
        listing.SoldAt = null;
        listing.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "LISTING_REACTIVATED",
            Target = $"listing:{listing.Id}",
            OldValue = ListingStatuses.Sold,
            NewValue = $"{listing.Status}|expiresAt={listing.ExpiresAt:O}",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        var detail = await ListingMapper.LoadDetailAsync(db, listing.Id, now, cancellationToken);
        return Success(detail!);
    }
}
