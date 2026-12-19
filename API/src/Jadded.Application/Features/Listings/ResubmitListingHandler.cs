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

public sealed record ResubmitListingRequest(Guid Id) : IRequest<Response<ListingDetailDto>>, ITransactionalRequest;

public sealed class ResubmitListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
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

        if (!string.Equals(listing.Status, ListingStatuses.NeedsRevision, StringComparison.Ordinal))
        {
            return Conflict<ListingDetailDto>(
                "Only listings in NeedsRevision status can be resubmitted.",
                ApiErrorCodes.ListingNotResubmittable);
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

        var now = timeProvider.GetUtcNow().UtcDateTime;
        listing.Status = ListingStatuses.PendingReview;
        listing.ModerationNote = null;
        listing.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "LISTING_RESUBMITTED",
            Target = $"listing:{listing.Id}",
            OldValue = ListingStatuses.NeedsRevision,
            NewValue = ListingStatuses.PendingReview,
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        var detail = await ListingMapper.LoadDetailAsync(db, listing.Id, cancellationToken);
        return Success(detail!);
    }
}
