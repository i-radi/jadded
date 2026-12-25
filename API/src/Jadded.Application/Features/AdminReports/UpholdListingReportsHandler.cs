using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.AdminReports;

public sealed record UpholdListingReportsRequest(
    Guid ListingId,
    string? Note) : IRequest<Response<ResolveReportsResponse>>, ITransactionalRequest;

public sealed partial class UpholdListingReportsHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IListingNotificationDispatcher notifier,
    TimeProvider timeProvider,
    ILogger<UpholdListingReportsHandler> logger)
    : ResponseHandler, IRequestHandler<UpholdListingReportsRequest, Response<ResolveReportsResponse>>
{
    public async Task<Response<ResolveReportsResponse>> Handle(
        UpholdListingReportsRequest request,
        CancellationToken cancellationToken)
    {
        var listing = await db.Listings.FirstOrDefaultAsync(l => l.Id == request.ListingId, cancellationToken);
        if (listing is null)
        {
            return NotFound<ResolveReportsResponse>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        var trimmedNote = request.Note?.Trim();
        if (string.IsNullOrWhiteSpace(trimmedNote) || trimmedNote.Length < 5 || trimmedNote.Length > 1000)
        {
            return UnprocessableEntity<ResolveReportsResponse>(
                "A resolution note between 5 and 1000 characters is required when upholding reports.",
                ApiErrorCodes.ModerationNoteRequired);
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
        var previousStatus = listing.Status;

        foreach (var report in openReports)
        {
            report.Status = ListingReportStatuses.Upheld;
            report.ResolvedBy = currentUser.Id;
            report.ResolvedAt = now;
            report.ResolutionNote = trimmedNote;
            report.UpdatedAt = now;
        }

        listing.Status = ListingStatuses.Rejected;
        listing.RejectionSource = ListingRejectionSources.Reports;
        listing.IsFeatured = false;
        listing.ModerationNote = trimmedNote;
        listing.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "REPORTS_UPHELD",
            Target = $"listing:{listing.Id}",
            OldValue = previousStatus,
            NewValue = $"resolved:{openReports.Count}",
            Reason = trimmedNote,
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        try
        {
            await notifier.NotifyListingRejectedAsync(
                listing.SellerId,
                listing.Id,
                listing.Title,
                trimmedNote,
                cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogNotificationFailed(logger, ex, listing.Id);
        }

        return Success(new ResolveReportsResponse(
            listing.Id,
            listing.Status,
            openReports.Count,
            ListingReportStatuses.Upheld));
    }

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "Failed to dispatch listing rejected notification for upheld reports on ListingId={ListingId}")]
    private static partial void LogNotificationFailed(ILogger logger, Exception ex, Guid listingId);
}
