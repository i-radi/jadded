using System.Text.Json;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.Listings;

public sealed record CreateListingReportRequest(
    Guid ListingId,
    string Reason,
    string? Details) : IRequest<Response<CreateListingReportResponse>>, ITransactionalRequest;

public sealed class CreateListingReportRequestValidator : AbstractValidator<CreateListingReportRequest>
{
    public CreateListingReportRequestValidator()
    {
        RuleFor(x => x.ListingId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Reason)
            .Must(ListingReportReasons.IsValid)
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Reason must be one of: FakePrice, MisleadingCondition, DisguisedMerchant, AlreadySold, Scam, Inappropriate.");
        RuleFor(x => x.Details)
            .MaximumLength(500).WithErrorCode(ApiErrorCodes.ValidationError)
            .When(x => x.Details is not null);
    }
}

public sealed partial class CreateListingReportHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IListingNotificationDispatcher notifier,
    TimeProvider timeProvider,
    ILogger<CreateListingReportHandler> logger)
    : ResponseHandler, IRequestHandler<CreateListingReportRequest, Response<CreateListingReportResponse>>
{
    public const string AutoHideThresholdSettingKey = "Moderation.AutoHideReportThreshold";
    public const int DefaultAutoHideThreshold = 3;

    public async Task<Response<CreateListingReportResponse>> Handle(
        CreateListingReportRequest request,
        CancellationToken cancellationToken)
    {
        var listing = await db.Listings
            .FirstOrDefaultAsync(l => l.Id == request.ListingId, cancellationToken);

        if (listing is null)
        {
            return NotFound<CreateListingReportResponse>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        if (listing.SellerId == currentUser.Id)
        {
            return Forbidden<CreateListingReportResponse>(
                "You cannot report your own listing.",
                ApiErrorCodes.CannotReportOwnListing);
        }

        if (!string.Equals(listing.Status, ListingStatuses.Approved, StringComparison.Ordinal))
        {
            return Conflict<CreateListingReportResponse>(
                "Only Approved listings can be reported.",
                ApiErrorCodes.ListingNotReportable);
        }

        var duplicateExists = await db.ListingReports
            .AsNoTracking()
            .AnyAsync(
                r => r.ListingId == listing.Id && r.ReporterId == currentUser.Id,
                cancellationToken);

        if (duplicateExists)
        {
            return Conflict<CreateListingReportResponse>(
                "You have already reported this listing.",
                ApiErrorCodes.DuplicateReport);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var trimmedDetails = string.IsNullOrWhiteSpace(request.Details) ? null : request.Details.Trim();

        var report = new ListingReport
        {
            Id = Guid.NewGuid(),
            ListingId = listing.Id,
            ReporterId = currentUser.Id,
            Reason = request.Reason,
            Details = trimmedDetails,
            Status = ListingReportStatuses.Open,
            CreatedAt = now,
            UpdatedAt = now,
        };

        db.ListingReports.Add(report);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            return Conflict<CreateListingReportResponse>(
                "You have already reported this listing.",
                ApiErrorCodes.DuplicateReport);
        }

        var openCount = await db.ListingReports
            .AsNoTracking()
            .Where(r => r.ListingId == listing.Id
                        && r.Status == ListingReportStatuses.Open
                        && db.Users.Any(u => u.Id == r.ReporterId))
            .Select(r => r.ReporterId)
            .Distinct()
            .CountAsync(cancellationToken);

        var threshold = await GetAutoHideThresholdAsync(cancellationToken);
        var autoHidden = false;

        if (openCount >= threshold && string.Equals(listing.Status, ListingStatuses.Approved, StringComparison.Ordinal))
        {
            listing.Status = ListingStatuses.SuspendedByReports;
            listing.IsFeatured = false;
            listing.UpdatedAt = now;
            autoHidden = true;

            db.AuditLogs.Add(new AuditLogRecord
            {
                Id = Guid.NewGuid(),
                ActorId = currentUser.Id,
                Action = "LISTING_AUTO_HIDDEN",
                Target = $"listing:{listing.Id}",
                OldValue = ListingStatuses.Approved,
                NewValue = $"openReports:{openCount}",
                CreatedAt = now,
                UpdatedAt = now,
            });

            await db.SaveChangesAsync(cancellationToken);

            try
            {
                await notifier.NotifyListingSuspendedByReportsAsync(
                    listing.SellerId,
                    listing.Id,
                    listing.Title,
                    openCount,
                    cancellationToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogNotificationFailed(logger, ex, listing.Id);
            }
        }

        return Created(new CreateListingReportResponse(
            report.Id,
            listing.Id,
            report.Status,
            autoHidden,
            openCount));
    }

    private async Task<int> GetAutoHideThresholdAsync(CancellationToken ct)
    {
        var raw = await db.AppSettings
            .AsNoTracking()
            .Where(s => s.Key == AutoHideThresholdSettingKey)
            .Select(s => s.ValueJson)
            .FirstOrDefaultAsync(ct);

        if (string.IsNullOrWhiteSpace(raw))
        {
            return DefaultAutoHideThreshold;
        }

        try
        {
            using var doc = JsonDocument.Parse(raw);
            var root = doc.RootElement;

            if (root.ValueKind == JsonValueKind.Number && root.TryGetInt32(out var direct) && direct > 0)
            {
                return direct;
            }

            if (root.ValueKind == JsonValueKind.Object
                && root.TryGetProperty("value", out var prop)
                && prop.ValueKind == JsonValueKind.Number
                && prop.TryGetInt32(out var nested)
                && nested > 0)
            {
                return nested;
            }
        }
        catch (JsonException)
        {
            // Fall back to default threshold when app_settings JSON is malformed.
        }

        return DefaultAutoHideThreshold;
    }

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "Failed to dispatch listing auto-hidden notification for ListingId={ListingId}")]
    private static partial void LogNotificationFailed(ILogger logger, Exception ex, Guid listingId);
}
