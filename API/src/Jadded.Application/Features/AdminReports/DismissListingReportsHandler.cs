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

namespace Jadded.Application.Features.AdminReports;

public sealed record DismissListingReportsRequest(
    Guid ListingId,
    string? Note) : IRequest<Response<ResolveReportsResponse>>, ITransactionalRequest;

public sealed class DismissListingReportsHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IListingNotificationDispatcher notifier,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<DismissListingReportsRequest, Response<ResolveReportsResponse>>
{
    public async Task<Response<ResolveReportsResponse>> Handle(
        DismissListingReportsRequest request,
        CancellationToken cancellationToken)
    {
        var listing = await db.Listings.FirstOrDefaultAsync(l => l.Id == request.ListingId, cancellationToken);
        if (listing is null)
        {
            return NotFound<ResolveReportsResponse>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        var openReports = await db.ListingReports
            .Where(r => r.ListingId == listing.Id && r.Status == ListingReportStatuses.Open)
            .ToListAsync(cancellationToken);

        if (openReports.Count == 0)
        {
            return Conflict<ResolveReportsResponse>(
                "No open reports found for this listing.",
                ApiErrorCodes.NoOpenReports);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var trimmedNote = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        if (trimmedNote is not null && trimmedNote.Length > 1000)
        {
            trimmedNote = trimmedNote[..1000];
        }

        foreach (var report in openReports)
        {
            report.Status = ListingReportStatuses.Dismissed;
            report.ResolvedBy = currentUser.Id;
            report.ResolvedAt = now;
            report.ResolutionNote = trimmedNote;
            report.UpdatedAt = now;
        }

        var previousStatus = listing.Status;
        if (string.Equals(listing.Status, ListingStatuses.SuspendedByReports, StringComparison.Ordinal))
        {
            if (listing.ExpiresAt is not null && listing.ExpiresAt <= now)
            {
                listing.Status = ListingStatuses.Expired;
                listing.IsFeatured = false;
            }
            else
            {
                listing.Status = ListingStatuses.Approved;
            }

            listing.UpdatedAt = now;
        }

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "REPORTS_DISMISSED",
            Target = $"listing:{listing.Id}",
            OldValue = previousStatus,
            NewValue = $"status:{listing.Status};resolved:{openReports.Count}",
            Reason = trimmedNote,
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        if (previousStatus == ListingStatuses.SuspendedByReports && listing.Status == ListingStatuses.Approved)
        {
            await notifier.NotifyListingRestoredAsync(listing.SellerId, listing.Id, listing.Title, cancellationToken);
        }

        return Success(new ResolveReportsResponse(
            listing.Id,
            listing.Status,
            openReports.Count,
            ListingReportStatuses.Dismissed));
    }
}
