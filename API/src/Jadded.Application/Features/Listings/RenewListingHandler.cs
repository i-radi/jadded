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

public sealed record RenewListingRequest(Guid Id)
    : IRequest<Response<ListingDetailDto>>, ITransactionalRequest, IDistributedLockRequest
{
    public string GetLockKey(ICurrentUser currentUser) => ListingSlots.LockKey(currentUser.Id);
}

/// <summary>Free renewal of an expired or soon-to-expire listing; content is unchanged, so no re-moderation.</summary>
public sealed class RenewListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    ISellerQuotaProvider quotaProvider,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<RenewListingRequest, Response<ListingDetailDto>>
{
    public async Task<Response<ListingDetailDto>> Handle(RenewListingRequest request, CancellationToken cancellationToken)
    {
        var listing = await db.Listings.FirstOrDefaultAsync(l => l.Id == request.Id, cancellationToken);
        if (listing is null)
        {
            return NotFound<ListingDetailDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        if (listing.SellerId != currentUser.Id)
        {
            return Forbidden<ListingDetailDto>("You do not have permission to renew this listing.", ApiErrorCodes.ListingForbidden);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (!ListingLifecycle.CanRenew(listing.Status, listing.ExpiresAt, now))
        {
            return Conflict<ListingDetailDto>(
                $"Only expired listings or listings with {ListingLifecycle.RenewWindowDays} days or less remaining can be renewed.",
                ApiErrorCodes.ListingNotRenewable);
        }

        // A listing that is still live already holds its slot.
        var holdsSlot = listing.Status == ListingStatuses.Approved
                        && !ListingLifecycle.IsPastExpiry(listing.Status, listing.ExpiresAt, now);
        if (!holdsSlot && await ListingSlots.RequireFreeSlotAsync<ListingDetailDto>(
                this, db, quotaProvider, currentUser.Id, now, cancellationToken) is { } noSlot)
        {
            return noSlot;
        }

        var quota = await quotaProvider.GetQuotaAsync(currentUser.Id, cancellationToken);
        var previous = $"{listing.Status}|expiresAt={listing.ExpiresAt:O}";
        listing.Status = ListingStatuses.Approved;
        listing.ExpiresAt = now.AddDays(quota.ListingDurationDays);
        listing.ExpiryReminderSentAt = null;
        listing.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "LISTING_RENEWED",
            Target = $"listing:{listing.Id}",
            OldValue = previous,
            NewValue = $"{listing.Status}|expiresAt={listing.ExpiresAt:O}",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        var detail = await ListingMapper.LoadDetailAsync(db, listing.Id, now, cancellationToken);
        return Success(detail!);
    }
}
