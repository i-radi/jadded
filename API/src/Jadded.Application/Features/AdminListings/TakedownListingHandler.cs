using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.AdminListings;

public sealed record TakedownListingRequest(
    Guid ListingId,
    string Reason) : IRequest<Response<ListingDetailDto>>, ITransactionalRequest;

public sealed class TakedownListingRequestValidator : AbstractValidator<TakedownListingRequest>
{
    public TakedownListingRequestValidator()
    {
        RuleFor(x => x.ListingId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Reason)
            .RequiredText("Reason", 500, "REASON_REQUIRED")
            .MinimumLength(5).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

/// <summary>Removes a live, expired or still-reactivatable listing for good (R8) and upholds its open reports (R16).</summary>
public sealed class TakedownListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IListingNotificationDispatcher notifier,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<TakedownListingRequest, Response<ListingDetailDto>>
{
    public async Task<Response<ListingDetailDto>> Handle(
        TakedownListingRequest request,
        CancellationToken cancellationToken)
    {
        var listing = await db.Listings.FirstOrDefaultAsync(l => l.Id == request.ListingId, cancellationToken);
        if (listing is null)
        {
            return NotFound<ListingDetailDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        // Expired and recently sold listings count too: the seller could bring them back without a review.
        var takedownable = listing.Status is ListingStatuses.Approved or ListingStatuses.SuspendedByReports or ListingStatuses.Expired
                           || ListingLifecycle.CanReactivate(listing.Status, listing.SoldAt, now);
        if (!takedownable)
        {
            return Conflict<ListingDetailDto>(
                $"Listings in '{listing.Status}' status cannot be taken down.",
                ApiErrorCodes.ListingNotTakedownable);
        }

        var reason = request.Reason.Trim();
        var previousStatus = listing.Status;

        var openReports = await db.ListingReports
            .Where(r => r.ListingId == listing.Id && r.Status == ListingReportStatuses.Open)
            .ToListAsync(cancellationToken);
        foreach (var report in openReports)
        {
            report.Status = ListingReportStatuses.Upheld;
            report.ResolvedBy = currentUser.Id;
            report.ResolvedAt = now;
            report.ResolutionNote = reason;
            report.UpdatedAt = now;
        }

        listing.Status = ListingStatuses.Rejected;
        listing.RejectionSource = ListingRejectionSources.Takedown;
        listing.ModerationNote = reason;
        listing.IsFeatured = false;
        listing.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "LISTING_TAKEDOWN",
            Target = $"listing:{listing.Id}",
            OldValue = previousStatus,
            NewValue = $"{listing.Status}|upheldReports:{openReports.Count}",
            Reason = reason,
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyListingTakenDownAsync(listing.SellerId, listing.Id, listing.Title, reason, cancellationToken);

        var detail = await ListingMapper.LoadDetailAsync(db, listing.Id, now, cancellationToken);
        return Success(detail!);
    }
}
