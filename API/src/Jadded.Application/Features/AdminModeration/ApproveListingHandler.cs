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

public sealed record ApproveListingRequest(
    Guid ListingId,
    string? Note) : IRequest<Response<ListingDetailDto>>, ITransactionalRequest;

public sealed partial class ApproveListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    ISellerQuotaProvider quotaProvider,
    IListingNotificationDispatcher notifier,
    TimeProvider timeProvider,
    ILogger<ApproveListingHandler> logger)
    : ResponseHandler, IRequestHandler<ApproveListingRequest, Response<ListingDetailDto>>
{
    public async Task<Response<ListingDetailDto>> Handle(
        ApproveListingRequest request,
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

        var quota = await quotaProvider.GetQuotaAsync(listing.SellerId, cancellationToken);
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var previousStatus = listing.Status;
        var trimmedNote = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        if (trimmedNote is not null && trimmedNote.Length > 1000)
        {
            trimmedNote = trimmedNote[..1000];
        }

        listing.Status = ListingStatuses.Approved;
        listing.ApprovedAt = now;
        listing.FirstPublishedAt ??= now;
        listing.ExpiresAt = now.AddDays(quota.ListingDurationDays);
        listing.ModerationNote = trimmedNote;
        listing.RejectionSource = null;
        listing.ExpiryReminderSentAt = null;
        listing.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "LISTING_APPROVED",
            Target = $"listing:{listing.Id}",
            OldValue = previousStatus,
            NewValue = ListingStatuses.Approved,
            Reason = trimmedNote,
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        try
        {
            await notifier.NotifyListingApprovedAsync(listing.SellerId, listing.Id, listing.Title, cancellationToken);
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
        Message = "Failed to dispatch listing approved notification for ListingId={ListingId}")]
    private static partial void LogNotificationFailed(ILogger logger, Exception ex, Guid listingId);
}
