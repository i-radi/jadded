using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Integrations;
using Jadded.Application.Notifications;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Listings;

public static class ListingPushData
{
    public const string Type = "listing";
    public const string Approved = "approved";
    public const string NeedsRevision = "needs_revision";
    public const string Rejected = "rejected";
    public const string Suspended = "suspended";
    public const string Expiring = "expiring";
    public const string Expired = "expired";
    public const string Takedown = "takedown";
    public const string Restored = "restored";
}

public interface IListingNotificationDispatcher
{
    Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken);
    Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken);
    Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken);
    Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken);
    Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken);
    Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken);
    Task NotifyListingTakenDownAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken);
    Task NotifyListingRestoredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken);

    /// <summary>One message per account after an unban. <paramref name="expiredCount"/> listings need a renewal.</summary>
    Task NotifyListingsRestoredAfterUnbanAsync(Guid sellerId, int restoredCount, int expiredCount, CancellationToken cancellationToken);
}

/// <summary>
/// Sends each listing event as an email plus a push to every device of the seller, in the seller's
/// stored language. Inside a transactional request nothing is sent until the transaction commits, so a
/// rolled-back request sends nothing. Delivery is best effort: a failing channel is logged and swallowed.
/// </summary>
public sealed partial class ListingNotificationDispatcher(
    IApplicationDBContext db,
    IEmailSender emailSender,
    IPushSender pushSender,
    IPostCommitActions postCommit,
    IOptions<PublicWebOptions> publicWeb,
    ILogger<ListingNotificationDispatcher> logger) : IListingNotificationDispatcher
{
    public const int PushTitleMaxLength = 80;

    private sealed record Content(string Subject, IReadOnlyList<string> Lines, string? Link = null);

    public Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) =>
        ScheduleAsync(
            sellerId,
            listingId,
            title,
            ListingPushData.Approved,
            isArabic => isArabic
                ? new Content(
                    "إعلانك اتنشر ✅",
                    [$"إعلانك \"{title}\" بقى منشور دلوقتي.", "شاركه مع صحابك وجيرانك عشان يتباع أسرع."],
                    publicWeb.Value.ListingUrl(listingId))
                : new Content(
                    "Your listing is live ✅",
                    [$"Your listing \"{title}\" is now live.", "Share it with friends and neighbours to sell it faster."],
                    publicWeb.Value.ListingUrl(listingId)),
            cancellationToken);

    public Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken) =>
        ScheduleAsync(
            sellerId,
            listingId,
            title,
            ListingPushData.NeedsRevision,
            isArabic => isArabic
                ? new Content("إعلانك محتاج تعديل", [$"إعلانك \"{title}\" محتاج تعديل قبل ما يتنشر.", $"ملاحظة المراجع: {note}"])
                : new Content("Your listing needs a change", [$"Your listing \"{title}\" needs a change before it can be published.", $"Reviewer note: {note}"]),
            cancellationToken);

    public Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) =>
        ScheduleAsync(
            sellerId,
            listingId,
            title,
            ListingPushData.Rejected,
            isArabic => isArabic
                ? new Content("إعلانك اترفض", [$"إعلانك \"{title}\" اترفض.", $"السبب: {reason}"])
                : new Content("Your listing was rejected", [$"Your listing \"{title}\" was rejected.", $"Reason: {reason}"]),
            cancellationToken);

    public Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken)
    {
        LogSuspendedByReports(logger, listingId, openReportsCount);
        return ScheduleAsync(
            sellerId,
            listingId,
            title,
            ListingPushData.Suspended,
            isArabic => isArabic
                ? new Content("إعلانك متوقف مؤقتًا للمراجعة", [$"إعلانك \"{title}\" متوقف مؤقتًا لحد ما نراجع البلاغات اللي وصلتنا عليه."])
                : new Content("Your listing is paused for review", [$"Your listing \"{title}\" is paused while we review the reports we received about it."]),
            cancellationToken);
    }

    public Task NotifyListingTakenDownAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken) =>
        ScheduleAsync(
            sellerId,
            listingId,
            title,
            ListingPushData.Takedown,
            isArabic => isArabic
                ? new Content("إعلانك اتشال من جَدِّد", [$"إدارة جَدِّد شالت إعلانك \"{title}\".", $"السبب: {reason}", "القرار ده نهائي."])
                : new Content("Your listing was removed", [$"Jadded removed your listing \"{title}\".", $"Reason: {reason}", "This decision is final."]),
            cancellationToken);

    public Task NotifyListingRestoredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) =>
        ScheduleAsync(
            sellerId,
            listingId,
            title,
            ListingPushData.Restored,
            isArabic => isArabic
                ? new Content("إعلانك رجع يظهر تاني", [$"راجعنا البلاغات وإعلانك \"{title}\" رجع يظهر تاني."], publicWeb.Value.ListingUrl(listingId))
                : new Content("Your listing is live again", [$"We reviewed the reports and your listing \"{title}\" is live again."], publicWeb.Value.ListingUrl(listingId)),
            cancellationToken);

    public Task NotifyListingsRestoredAfterUnbanAsync(Guid sellerId, int restoredCount, int expiredCount, CancellationToken cancellationToken) =>
        ScheduleAsync(
            sellerId,
            null,
            null,
            ListingPushData.Restored,
            isArabic =>
            {
                List<string> lines = [isArabic ? "حسابك اشتغل تاني." : "Your account is active again."];
                if (restoredCount > 0)
                {
                    lines.Add(isArabic ? $"عدد الإعلانات اللي رجعت: {restoredCount}." : $"Listings restored: {restoredCount}.");
                }

                if (expiredCount > 0)
                {
                    lines.Add(isArabic
                        ? $"إعلانات منتهية تقدر تجددها من \"إعلاناتي\": {expiredCount}."
                        : $"Expired listings you can renew in \"My listings\": {expiredCount}.");
                }

                return new Content(isArabic ? "إعلاناتك رجعت" : "Your listings are back", lines);
            },
            cancellationToken);

    public Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken) =>
        ScheduleAsync(
            sellerId,
            listingId,
            title,
            ListingPushData.Expiring,
            isArabic => isArabic
                ? new Content("إعلانك هينتهي خلال 3 أيام", [$"إعلانك \"{title}\" هينتهي خلال 3 أيام.", "التجديد مجاني وبضغطة واحدة من صفحة \"إعلاناتي\"."])
                : new Content("Your listing expires in 3 days", [$"Your listing \"{title}\" expires in 3 days.", "Renewing is free and takes one tap in \"My listings\"."]),
            cancellationToken);

    public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken) =>
        ScheduleAsync(
            sellerId,
            listingId,
            title,
            ListingPushData.Expired,
            isArabic => isArabic
                ? new Content("إعلانك انتهى — جدِّده مجانًا", [$"إعلانك \"{title}\" انتهى ومبقاش ظاهر.", "جدِّده مجانًا بضغطة واحدة من صفحة \"إعلاناتي\"."])
                : new Content("Your listing expired — renew it for free", [$"Your listing \"{title}\" has expired and is no longer visible.", "Renew it for free with one tap in \"My listings\"."]),
            cancellationToken);

    private Task ScheduleAsync(
        Guid sellerId,
        Guid? listingId,
        string? title,
        string pushEvent,
        Func<bool, Content> build,
        CancellationToken cancellationToken)
    {
        if (!postCommit.IsActive)
        {
            return DispatchAsync(sellerId, listingId, title, pushEvent, build, cancellationToken);
        }

        postCommit.Register((committed, ct) => committed
            ? DispatchAsync(sellerId, listingId, title, pushEvent, build, ct)
            : Task.CompletedTask);
        return Task.CompletedTask;
    }

    private async Task DispatchAsync(
        Guid sellerId,
        Guid? listingId,
        string? title,
        string pushEvent,
        Func<bool, Content> build,
        CancellationToken cancellationToken)
    {
        string email;
        Content content;
        bool isArabic;
        try
        {
            if (listingId is { } id && !await IsStillRelevantAsync(id, pushEvent, cancellationToken))
            {
                return;
            }

            var recipient = await db.Users
                .AsNoTracking()
                .Where(u => u.Id == sellerId && u.IsActive && !u.IsBanned && !u.IsDeleted)
                .Select(u => u.Email)
                .FirstOrDefaultAsync(cancellationToken);
            if (recipient is null)
            {
                return;
            }

            email = recipient;
            isArabic = await db.PreferredLanguageOfAsync(sellerId, cancellationToken) == UserLanguages.Arabic;
            content = build(isArabic);
        }
        catch (Exception ex) when (IsDeliveryFailure(ex, cancellationToken))
        {
            LogLookupFailed(logger, ex, pushEvent, listingId);
            return;
        }

        await TrySendEmailAsync(email, content, isArabic, pushEvent, listingId, cancellationToken);
        // An account-wide message has no listing: its push body is the message itself.
        await TrySendPushAsync(sellerId, listingId, title ?? string.Join(' ', content.Lines), content.Subject, pushEvent, cancellationToken);
    }

    /// <summary>A deleted listing gets no message, nor does an expiry message once the listing was renewed.</summary>
    private async Task<bool> IsStillRelevantAsync(Guid listingId, string pushEvent, CancellationToken cancellationToken)
    {
        var status = await db.Listings
            .AsNoTracking()
            .Where(l => l.Id == listingId && !l.IsDeleted)
            .Select(l => l.Status)
            .FirstOrDefaultAsync(cancellationToken);

        return pushEvent switch
        {
            ListingPushData.Expired => status == ListingStatuses.Expired,
            ListingPushData.Expiring or ListingPushData.Restored => status == ListingStatuses.Approved,
            _ => status is not null,
        };
    }

    private async Task TrySendEmailAsync(
        string toEmail,
        Content content,
        bool isArabic,
        string pushEvent,
        Guid? listingId,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(toEmail))
        {
            return;
        }

        try
        {
            var (lang, dir) = isArabic ? ("ar", "rtl") : ("en", "ltr");
            var text = string.Join('\n', content.Lines);
            var paragraphs = string.Concat(content.Lines.Select(line => $"<p>{WebUtility.HtmlEncode(line)}</p>"));
            if (content.Link is { } link)
            {
                text = $"{text}\n{link}";
                var encodedLink = WebUtility.HtmlEncode(link);
                paragraphs = $"{paragraphs}<p><a href=\"{encodedLink}\">{encodedLink}</a></p>";
            }

            var html = $"<html lang=\"{lang}\" dir=\"{dir}\"><body style=\"font-family:Arial,sans-serif;direction:{dir};\">{paragraphs}</body></html>";
            await emailSender.SendAsync(new EmailMessage(toEmail, content.Subject, text, html), cancellationToken);
        }
        catch (Exception ex) when (IsDeliveryFailure(ex, cancellationToken))
        {
            LogEmailFailed(logger, ex, pushEvent, listingId);
        }
    }

    private async Task TrySendPushAsync(
        Guid sellerId,
        Guid? listingId,
        string title,
        string pushTitle,
        string pushEvent,
        CancellationToken cancellationToken)
    {
        try
        {
            var tokens = await db.DevicePushTokens
                .Where(t => t.UserId == sellerId)
                .ToListAsync(cancellationToken);
            if (tokens.Count == 0)
            {
                return;
            }

            var data = new Dictionary<string, string>(StringComparer.Ordinal)
            {
                ["type"] = ListingPushData.Type,
                ["event"] = pushEvent,
            };
            if (listingId is { } id)
            {
                data["listingId"] = id.ToString();
            }

            var body = Truncate(title);
            var messages = tokens
                .Select(t => new PushMessage(t.Token, pushTitle, body, data))
                .ToList();

            var invalid = await pushSender.SendAsync(messages, cancellationToken);
            if (invalid.Count > 0)
            {
                var invalidSet = invalid.ToHashSet(StringComparer.Ordinal);
                db.DevicePushTokens.RemoveRange(tokens.Where(t => invalidSet.Contains(t.Token)));
                await db.SaveChangesAsync(cancellationToken);
            }
        }
        catch (Exception ex) when (IsDeliveryFailure(ex, cancellationToken))
        {
            LogPushFailed(logger, ex, pushEvent, listingId);
        }
    }

    // An HTTP timeout surfaces as a cancellation too; only a cancelled caller should propagate.
    private static bool IsDeliveryFailure(Exception ex, CancellationToken cancellationToken) =>
        ex is not OperationCanceledException || !cancellationToken.IsCancellationRequested;

    private static string Truncate(string title)
    {
        if (title.Length <= PushTitleMaxLength)
        {
            return title;
        }

        var length = PushTitleMaxLength - 1;
        if (char.IsHighSurrogate(title[length - 1]))
        {
            length--;
        }

        return $"{title[..length]}…";
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Listing {ListingId} suspended with {OpenReportsCount} open reports")]
    private static partial void LogSuspendedByReports(ILogger logger, Guid listingId, int openReportsCount);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Failed to prepare listing notification {PushEvent} for ListingId={ListingId}")]
    private static partial void LogLookupFailed(ILogger logger, Exception ex, string pushEvent, Guid? listingId);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Failed to send listing email {PushEvent} for ListingId={ListingId}")]
    private static partial void LogEmailFailed(ILogger logger, Exception ex, string pushEvent, Guid? listingId);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Failed to send listing push {PushEvent} for ListingId={ListingId}")]
    private static partial void LogPushFailed(ILogger logger, Exception ex, string pushEvent, Guid? listingId);
}
