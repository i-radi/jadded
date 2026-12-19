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

public sealed record DeleteListingRequest(Guid Id) : IRequest<Response<Unit>>, ITransactionalRequest;

public sealed class DeleteListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<DeleteListingRequest, Response<Unit>>
{
    public async Task<Response<Unit>> Handle(
        DeleteListingRequest request,
        CancellationToken cancellationToken)
    {
        var listing = await db.Listings
            .Include(l => l.Photos)
            .FirstOrDefaultAsync(l => l.Id == request.Id, cancellationToken);

        if (listing is null)
        {
            return NotFound<Unit>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        if (listing.SellerId != currentUser.Id)
        {
            return Forbidden<Unit>(
                "You do not have permission to delete this listing.",
                ApiErrorCodes.ListingForbidden);
        }

        if (string.Equals(listing.Status, ListingStatuses.SuspendedByReports, StringComparison.Ordinal))
        {
            return Conflict<Unit>(
                "Listings suspended for reports cannot be deleted while under review.",
                ApiErrorCodes.ListingUnderReviewCannotDelete);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        listing.IsFeatured = false;
        listing.IsDeleted = true;
        listing.DeletedAt = now;
        listing.DeletedBy = currentUser.Id;
        listing.UpdatedAt = now;

        foreach (var photo in listing.Photos)
        {
            photo.IsDeleted = true;
            photo.DeletedAt = now;
            photo.DeletedBy = currentUser.Id;
            photo.UpdatedAt = now;
        }

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "LISTING_DELETED",
            Target = $"listing:{listing.Id}",
            OldValue = listing.Status,
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        return NoContent();
    }
}
