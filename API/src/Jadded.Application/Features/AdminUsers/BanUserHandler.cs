using System.Net;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;
using Jadded.Application.Notifications;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.AdminUsers;

public sealed record BanUserRequest(
    Guid UserId,
    string Reason) : IRequest<Response<AdminUserSummaryDto>>, ITransactionalRequest;

public sealed class BanUserRequestValidator : AbstractValidator<BanUserRequest>
{
    public BanUserRequestValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Reason)
            .RequiredText("Reason", 500, "REASON_REQUIRED")
            .MinimumLength(5).WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Reason must be at least 5 characters.");
    }
}

public sealed partial class BanUserHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IAccessTokenStateCheck accessTokenStateCheck,
    IEmailSender emailSender,
    IEffectivePlanResolver effectivePlans,
    TimeProvider timeProvider,
    ILogger<BanUserHandler> logger)
    : ResponseHandler, IRequestHandler<BanUserRequest, Response<AdminUserSummaryDto>>
{
    public async Task<Response<AdminUserSummaryDto>> Handle(
        BanUserRequest request,
        CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == request.UserId, cancellationToken);
        if (user is null)
        {
            return NotFound<AdminUserSummaryDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (user.Id == currentUser.Id || string.Equals(user.Role, UserRoles.Admin, StringComparison.Ordinal))
        {
            return BadRequest<AdminUserSummaryDto>(
                "Admin accounts cannot be banned.",
                ApiErrorCodes.CannotBanAdmin);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var trimmedReason = request.Reason.Trim();
        var previousIsBanned = user.IsBanned;

        user.IsBanned = true;
        user.BanReason = trimmedReason;
        user.BannedAt = now;
        user.UpdatedAt = now;

        ListingLimitOverrides.Clear(db, user, currentUser.Id, trimmedReason, now);

        var activeTokens = await db.RefreshTokens
            .Where(t => t.UserId == user.Id && t.RevokedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAt = now;
            token.UpdatedAt = now;
        }

        var sellerListings = await db.Listings
            .Where(l => l.SellerId == user.Id && ListingStatuses.QuotaConsuming.Contains(l.Status))
            .ToListAsync(cancellationToken);

        foreach (var listing in sellerListings)
        {
            listing.StatusBeforeBan = listing.Status;
            listing.NoteBeforeBan = listing.ModerationNote;
            listing.Status = ListingStatuses.Rejected;
            listing.RejectionSource = ListingRejectionSources.Ban;
            listing.ModerationNote = "Account banned";
            listing.IsFeatured = false;
            listing.UpdatedAt = now;
        }

        var pushTokens = await db.DevicePushTokens
            .Where(t => t.UserId == user.Id)
            .ToListAsync(cancellationToken);

        db.DevicePushTokens.RemoveRange(pushTokens);

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "USER_BANNED",
            Target = $"user:{user.Id}",
            OldValue = previousIsBanned.ToString(),
            NewValue = "true",
            Reason = trimmedReason,
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        accessTokenStateCheck.InvalidateUser(user.Id);

        await TrySendBanEmailAsync(user, trimmedReason, cancellationToken);

        return Success(await AdminUserMapper.ToSummaryAsync(db, effectivePlans, user, now, cancellationToken));
    }

    private async Task TrySendBanEmailAsync(User user, string reason, CancellationToken cancellationToken)
    {
        var toEmail = user.Email;
        try
        {
            var isArabic = user.PreferredLanguage == UserLanguages.Arabic;

            var (subject, text, html) = isArabic
                ? (
                    "تم تعليق حسابك في جَدِّد - Jadded",
                    $"تم حظر حسابك في جَدِّد.\nالسبب: {reason}",
                    $"<html lang=\"ar\" dir=\"rtl\"><body style=\"font-family:Arial,sans-serif;direction:rtl;\"><p>تم حظر حسابك في جَدِّد.</p><p><strong>السبب:</strong> {WebUtility.HtmlEncode(reason)}</p></body></html>")
                : (
                    "Your Jadded account has been suspended",
                    $"Your Jadded account has been banned.\nReason: {reason}",
                    $"<html lang=\"en\" dir=\"ltr\"><body style=\"font-family:Arial,sans-serif;direction:ltr;\"><p>Your Jadded account has been banned.</p><p><strong>Reason:</strong> {WebUtility.HtmlEncode(reason)}</p></body></html>");

            await emailSender.SendAsync(new EmailMessage(toEmail, subject, text, html), cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogBanEmailFailed(logger, ex, toEmail);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Failed to send ban notification email to {Email}")]
    private static partial void LogBanEmailFailed(ILogger logger, Exception ex, string email);
}
