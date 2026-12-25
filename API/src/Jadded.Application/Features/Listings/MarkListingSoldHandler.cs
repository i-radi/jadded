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

public sealed record MarkListingSoldRequest(Guid Id) : IRequest<Response<ListingDetailDto>>, ITransactionalRequest;

public sealed class MarkListingSoldHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<MarkListingSoldRequest, Response<ListingDetailDto>>
{
    public async Task<Response<ListingDetailDto>> Handle(
        MarkListingSoldRequest request,
        CancellationToken cancellationToken)
    {
        var listing = await db.Listings.FirstOrDefaultAsync(l => l.Id == request.Id, cancellationToken);
        if (listing is null)
        {
            return NotFound<ListingDetailDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        if (listing.SellerId != currentUser.Id)
        {
            return Forbidden<ListingDetailDto>(
                "You do not have permission to update this listing.",
                ApiErrorCodes.ListingForbidden);
        }

        if (!string.Equals(listing.Status, ListingStatuses.Approved, StringComparison.Ordinal))
        {
            return Conflict<ListingDetailDto>(
                "Only Approved listings can be marked as sold.",
                ApiErrorCodes.ListingNotMarkableSold);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        listing.Status = ListingStatuses.Sold;
        listing.SoldAt = now;
        listing.IsFeatured = false;
        listing.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "LISTING_MARKED_SOLD",
            Target = $"listing:{listing.Id}",
            OldValue = ListingStatuses.Approved,
            NewValue = ListingStatuses.Sold,
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        var detail = await ListingMapper.LoadDetailAsync(db, listing.Id, now, cancellationToken);
        return Success(detail!);
    }
}
