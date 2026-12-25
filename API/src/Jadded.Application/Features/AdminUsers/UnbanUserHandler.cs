using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.AdminUsers;

public sealed record UnbanUserRequest(
    Guid UserId,
    string? Note) : IRequest<Response<AdminUserSummaryDto>>, ITransactionalRequest;

public sealed class UnbanUserRequestValidator : AbstractValidator<UnbanUserRequest>
{
    public UnbanUserRequestValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Note).MaximumLength(500).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class UnbanUserHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IAccessTokenStateCheck accessTokenStateCheck,
    ISellerQuotaProvider quotaProvider,
    IListingNotificationDispatcher notifier,
    IEffectivePlanResolver effectivePlans,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UnbanUserRequest, Response<AdminUserSummaryDto>>
{
    public async Task<Response<AdminUserSummaryDto>> Handle(
        UnbanUserRequest request,
        CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == request.UserId, cancellationToken);
        if (user is null)
        {
            return NotFound<AdminUserSummaryDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var previousReason = user.BanReason;

        user.IsBanned = false;
        user.BanReason = null;
        user.BannedAt = null;
        user.UpdatedAt = now;

        var (restored, expired) = await RestoreBannedListingsAsync(user.Id, now, cancellationToken);

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "USER_UNBANNED",
            Target = $"user:{user.Id}",
            OldValue = previousReason ?? "true",
            NewValue = $"false|restored:{restored}|expired:{expired}",
            Reason = request.Note?.Trim(),
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        accessTokenStateCheck.InvalidateUser(user.Id);

        if (restored + expired > 0)
        {
            await notifier.NotifyListingsRestoredAfterUnbanAsync(user.Id, restored, expired, cancellationToken);
        }

        return Success(await AdminUserMapper.ToSummaryAsync(db, effectivePlans, user, now, cancellationToken));
    }

    /// <summary>
    /// Puts the listings the ban rejected back where they were, oldest approval first, never past the seller's
    /// limit. <c>Restored</c> counts listings back in their previous state, <c>Expired</c> those left to renew.
    /// </summary>
    private async Task<(int Restored, int Expired)> RestoreBannedListingsAsync(Guid sellerId, DateTime now, CancellationToken ct)
    {
        var banned = await db.Listings
            .Where(l => l.SellerId == sellerId
                        && l.Status == ListingStatuses.Rejected
                        && l.RejectionSource == ListingRejectionSources.Ban)
            .ToListAsync(ct);
        if (banned.Count == 0)
        {
            return (0, 0);
        }

        var limit = (await quotaProvider.GetQuotaAsync(sellerId, ct)).MaxActiveListings;
        var used = await db.Listings.AsNoTracking().CountAsync(ListingLifecycle.OccupiesSlot(sellerId, now), ct);
        var restored = 0;
        var expired = 0;

        foreach (var listing in banned.OrderBy(l => l.ApprovedAt ?? DateTime.MaxValue).ThenBy(l => l.CreatedAt))
        {
            var lapsed = listing.ExpiresAt is not null && listing.ExpiresAt <= now;

            // Bans made before the previous status was stored: only a still-running approval comes back.
            var target = listing.StatusBeforeBan
                ?? (listing.ApprovedAt is not null && !lapsed ? ListingStatuses.Approved : null);
            if (target is null)
            {
                continue;
            }

            // Its reports may have been dismissed during the ban, which would leave it suspended for ever.
            if (target == ListingStatuses.SuspendedByReports
                && !await db.ListingReports.AnyAsync(r => r.ListingId == listing.Id && r.Status == ListingReportStatuses.Open, ct))
            {
                target = ListingStatuses.Approved;
            }

            if (target == ListingStatuses.Approved && lapsed)
            {
                target = ListingStatuses.Expired;
            }

            string? rejectionSource = null;
            var takesSlot = target != ListingStatuses.Expired
                            && !(target == ListingStatuses.SuspendedByReports && lapsed);
            if (takesSlot && limit is { } max && used >= max)
            {
                if (target == ListingStatuses.Approved)
                {
                    target = ListingStatuses.Expired;
                    listing.ExpiresAt = now;
                }
                else if (target == ListingStatuses.SuspendedByReports)
                {
                    // Stays under review without a slot; renewing it must not skip the reports.
                    listing.ExpiresAt = now;
                }
                else
                {
                    // Never reviewed, so it cannot be left renewable: it goes back through resubmission.
                    target = ListingStatuses.Rejected;
                    rejectionSource = ListingRejectionSources.Moderation;
                }
            }
            else if (takesSlot)
            {
                used++;
            }

            listing.Status = target;
            listing.RejectionSource = rejectionSource;
            // Only a revision request has a note the seller still needs.
            listing.ModerationNote = listing.StatusBeforeBan == ListingStatuses.NeedsRevision ? listing.NoteBeforeBan : null;
            listing.StatusBeforeBan = null;
            listing.NoteBeforeBan = null;
            listing.UpdatedAt = now;
            if (target == ListingStatuses.PendingReview)
            {
                listing.ReviewEnteredAt = now;
            }

            if (target == ListingStatuses.Expired)
            {
                expired++;
            }
            else if (target != ListingStatuses.Rejected)
            {
                restored++;
            }
        }

        return (restored, expired);
    }
}
