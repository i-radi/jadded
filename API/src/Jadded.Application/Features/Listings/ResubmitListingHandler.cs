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

public sealed record ResubmitListingRequest(Guid Id)
    : IRequest<Response<ListingDetailDto>>, ITransactionalRequest, IDistributedLockRequest
{
    public string GetLockKey(ICurrentUser currentUser) => ListingSlots.LockKey(currentUser.Id);
}

public sealed class ResubmitListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    ISellerQuotaProvider quotaProvider,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ResubmitListingRequest, Response<ListingDetailDto>>
{
    public async Task<Response<ListingDetailDto>> Handle(
        ResubmitListingRequest request,
        CancellationToken cancellationToken)
    {
        var listing = await db.Listings
            .Include(l => l.Photos)
            .FirstOrDefaultAsync(l => l.Id == request.Id, cancellationToken);

        if (listing is null)
        {
            return NotFound<ListingDetailDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        if (listing.SellerId != currentUser.Id)
        {
            return Forbidden<ListingDetailDto>(
                "You do not have permission to resubmit this listing.",
                ApiErrorCodes.ListingForbidden);
        }

        var rejected = listing.Status == ListingStatuses.Rejected;
        if (!ListingLifecycle.CanResubmit(listing.Status, listing.RejectionSource))
        {
            return rejected
                ? Conflict<ListingDetailDto>("This rejection is final.", ApiErrorCodes.ListingNotEditable)
                : Conflict<ListingDetailDto>(
                    "Only listings in NeedsRevision status or rejected in moderation can be resubmitted.",
                    ApiErrorCodes.ListingNotResubmittable);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        // NeedsRevision already holds its slot; a rejected listing has to take one again.
        if (rejected && await ListingSlots.RequireFreeSlotAsync<ListingDetailDto>(
                this, db, quotaProvider, currentUser.Id, now, cancellationToken) is { } noSlot)
        {
            return noSlot;
        }

        if (listing.Photos.Count < CreateListingHandler.MinPhotos || listing.Photos.Count > CreateListingHandler.MaxPhotos)
        {
            return UnprocessableEntity<ListingDetailDto>(
                $"Between {CreateListingHandler.MinPhotos} and {CreateListingHandler.MaxPhotos} photos are required.",
                ApiErrorCodes.ListingMinPhotosRequired);
        }

        var (_, ruleError) = await ListingMapper.ValidateListingRulesAsync<ListingDetailDto>(
            db,
            this,
            listing.CategoryId,
            listing.DistrictId,
            listing.PriceEgp,
            listing.Condition,
            listing.DefectDescription,
            listing.AttributesJson,
            cancellationToken);

        if (ruleError is not null)
        {
            return ruleError;
        }

        var previousStatus = listing.Status;
        listing.Status = ListingStatuses.PendingReview;
        listing.ReviewEnteredAt = now;
        listing.ModerationNote = null;
        listing.RejectionSource = null;
        listing.ApprovedAt = null;
        listing.ExpiresAt = null;
        listing.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "LISTING_RESUBMITTED",
            Target = $"listing:{listing.Id}",
            OldValue = previousStatus,
            NewValue = ListingStatuses.PendingReview,
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        var detail = await ListingMapper.LoadDetailAsync(db, listing.Id, now, cancellationToken);
        return Success(detail!);
    }
}
