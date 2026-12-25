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

namespace Jadded.Application.Features.AdminModeration;

public sealed record RejectListingRequest(
    Guid ListingId,
    string? Note) : IRequest<Response<ListingDetailDto>>, ITransactionalRequest;

public sealed partial class RejectListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IListingNotificationDispatcher notifier,
    TimeProvider timeProvider,
    ILogger<RejectListingHandler> logger)
    : ResponseHandler, IRequestHandler<RejectListingRequest, Response<ListingDetailDto>>
{
    public async Task<Response<ListingDetailDto>> Handle(
        RejectListingRequest request,
        CancellationToken cancellationToken)
    {
        var listing = await db.Listings.FirstOrDefaultAsync(l => l.Id == request.ListingId, cancellationToken);
        if (listing is null)
        {
            return NotFound<ListingDetailDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        if (!string.Equals(listing.Status, ListingStatuses.PendingReview, StringComparison.Ordinal)
            && !string.Equals(listing.Status, ListingStatuses.NeedsRevision, StringComparison.Ordinal))
        {
            return Conflict<ListingDetailDto>(
                $"Listings in '{listing.Status}' status cannot be moderated.",
                ApiErrorCodes.ListingNotModeratable);
        }

        var trimmedNote = request.Note?.Trim();
        if (string.IsNullOrWhiteSpace(trimmedNote) || trimmedNote.Length < 5 || trimmedNote.Length > 1000)
        {
            return UnprocessableEntity<ListingDetailDto>(
                "A rejection reason between 5 and 1000 characters is required.",
                ApiErrorCodes.ModerationNoteRequired);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var previousStatus = listing.Status;

        listing.Status = ListingStatuses.Rejected;
        listing.RejectionSource = ListingRejectionSources.Moderation;
        listing.ModerationNote = trimmedNote;
        listing.IsFeatured = false;
        listing.UpdatedAt = now;

        // A resubmission needs a new upload.
        if (await ListingVideos.CurrentAsync(db, listing.Id, cancellationToken) is { } video)
        {
            await ListingVideos.RemoveAsync(db, video, reason: null, now, cancellationToken);
        }

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "LISTING_REJECTED",
            Target = $"listing:{listing.Id}",
            OldValue = previousStatus,
            NewValue = ListingStatuses.Rejected,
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

        var detail = await ListingMapper.LoadDetailAsync(db, listing.Id, now, cancellationToken);
        return Success(detail!);
    }

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "Failed to dispatch listing rejected notification for ListingId={ListingId}")]
    private static partial void LogNotificationFailed(ILogger logger, Exception ex, Guid listingId);
}
