using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Notifications;

namespace Jadded.Application.Features.Listings;

public interface IListingNotificationDispatcher
{
    Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken);
    Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken);
    Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken);
    Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken);
    Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken);
    Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken);
}

public sealed partial class LoggingListingNotificationDispatcher(
    IApplicationDBContext db,
    IEmailSender emailSender,
    IRequestHeaderAccessor headerAccessor,
    ILogger<LoggingListingNotificationDispatcher> logger) : IListingNotificationDispatcher
{
    public Task NotifyListingExpiredAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken)
    {
        LogListingExpired(logger, sellerId, listingId, title);
        return Task.CompletedTask;
    }

    public Task NotifyListingExpiringAsync(Guid sellerId, Guid listingId, string title, DateTime expiresAt, CancellationToken cancellationToken)
    {
        LogListingExpiring(logger, sellerId, listingId, title, expiresAt);
        return Task.CompletedTask;
    }

    public Task NotifyListingApprovedAsync(Guid sellerId, Guid listingId, string title, CancellationToken cancellationToken)
    {
        LogListingApproved(logger, sellerId, listingId, title);
        return Task.CompletedTask;
    }

    public async Task NotifyListingNeedsRevisionAsync(Guid sellerId, Guid listingId, string title, string note, CancellationToken cancellationToken)
    {
        LogListingNeedsRevision(logger, sellerId, listingId, title);
        await TrySendSellerEmailAsync(
            sellerId,
            listingId,
            isArabic => isArabic
                ? (
                    "إعلانك يحتاج إلى تعديل - Jadded",
                    $"إعلانك \"{title}\" يحتاج إلى تعديل قبل نشره.\nملاحظة المراجع: {note}",
                    $"<html lang=\"ar\" dir=\"rtl\"><body style=\"font-family:Arial,sans-serif;direction:rtl;\"><p>إعلانك <strong>{WebUtility.HtmlEncode(title)}</strong> يحتاج إلى تعديل قبل نشره.</p><p><strong>ملاحظة المراجع:</strong> {WebUtility.HtmlEncode(note)}</p></body></html>")
                : (
                    "Your Jadded listing needs revision",
                    $"Your listing \"{title}\" needs revision before publishing.\nReviewer note: {note}",
                    $"<html lang=\"en\" dir=\"ltr\"><body style=\"font-family:Arial,sans-serif;direction:ltr;\"><p>Your listing <strong>{WebUtility.HtmlEncode(title)}</strong> needs revision before publishing.</p><p><strong>Reviewer note:</strong> {WebUtility.HtmlEncode(note)}</p></body></html>"),
            cancellationToken);
    }

    public async Task NotifyListingRejectedAsync(Guid sellerId, Guid listingId, string title, string reason, CancellationToken cancellationToken)
    {
        LogListingRejected(logger, sellerId, listingId, title);
        await TrySendSellerEmailAsync(
            sellerId,
            listingId,
            isArabic => isArabic
                ? (
                    "تم رفض إعلانك - Jadded",
                    $"تم رفض إعلانك \"{title}\".\nالسبب: {reason}",
                    $"<html lang=\"ar\" dir=\"rtl\"><body style=\"font-family:Arial,sans-serif;direction:rtl;\"><p>تم رفض إعلانك <strong>{WebUtility.HtmlEncode(title)}</strong>.</p><p><strong>السبب:</strong> {WebUtility.HtmlEncode(reason)}</p></body></html>")
                : (
                    "Your Jadded listing was rejected",
                    $"Your listing \"{title}\" was rejected.\nReason: {reason}",
                    $"<html lang=\"en\" dir=\"ltr\"><body style=\"font-family:Arial,sans-serif;direction:ltr;\"><p>Your listing <strong>{WebUtility.HtmlEncode(title)}</strong> was rejected.</p><p><strong>Reason:</strong> {WebUtility.HtmlEncode(reason)}</p></body></html>"),
            cancellationToken);
    }

    public async Task NotifyListingSuspendedByReportsAsync(Guid sellerId, Guid listingId, string title, int openReportsCount, CancellationToken cancellationToken)
    {
        LogListingSuspendedByReports(logger, sellerId, listingId, title, openReportsCount);
        await TrySendSellerEmailAsync(
            sellerId,
            listingId,
            isArabic => isArabic
                ? (
                    "تم إيقاف إعلانك مؤقتاً للمراجعة - Jadded",
                    $"تم إيقاف إعلانك \"{title}\" مؤقتاً للمراجعة بعد استلام {openReportsCount} بلاغات.",
                    $"<html lang=\"ar\" dir=\"rtl\"><body style=\"font-family:Arial,sans-serif;direction:rtl;\"><p>تم إيقاف إعلانك <strong>{WebUtility.HtmlEncode(title)}</strong> مؤقتاً للمراجعة بعد استلام {openReportsCount} بلاغات.</p></body></html>")
                : (
                    "Your Jadded listing has been paused for review",
                    $"Your listing \"{title}\" has been paused for review after receiving {openReportsCount} reports.",
                    $"<html lang=\"en\" dir=\"ltr\"><body style=\"font-family:Arial,sans-serif;direction:ltr;\"><p>Your listing <strong>{WebUtility.HtmlEncode(title)}</strong> has been paused for review after receiving {openReportsCount} reports.</p></body></html>"),
            cancellationToken);
    }

    private async Task TrySendSellerEmailAsync(
        Guid sellerId,
        Guid listingId,
        Func<bool, (string Subject, string Text, string Html)> buildContent,
        CancellationToken cancellationToken)
    {
        try
        {
            var sellerEmail = await db.Users
                .AsNoTracking()
                .Where(u => u.Id == sellerId)
                .Select(u => u.Email)
                .FirstOrDefaultAsync(cancellationToken);

            if (string.IsNullOrWhiteSpace(sellerEmail))
            {
                return;
            }

            var acceptLanguage = headerAccessor.GetHeader("Accept-Language");
            var isArabic = string.IsNullOrWhiteSpace(acceptLanguage)
                || acceptLanguage.Trim().StartsWith("ar", StringComparison.OrdinalIgnoreCase);

            var (subject, text, html) = buildContent(isArabic);
            await emailSender.SendAsync(new EmailMessage(sellerEmail, subject, text, html), cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogNotificationEmailFailed(logger, ex, listingId, sellerId);
        }
    }

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "Listing expired notification queued (in-app/push hook; Email=No): SellerId={SellerId}, ListingId={ListingId}, Title={Title}")]
    private static partial void LogListingExpired(ILogger logger, Guid sellerId, Guid listingId, string title);

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "Listing expiring notification queued (in-app/push hook; Email=No): SellerId={SellerId}, ListingId={ListingId}, Title={Title}, ExpiresAt={ExpiresAt}")]
    private static partial void LogListingExpiring(ILogger logger, Guid sellerId, Guid listingId, string title, DateTime expiresAt);

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "Listing approved notification queued (in-app/push hook; Email=No): SellerId={SellerId}, ListingId={ListingId}, Title={Title}")]
    private static partial void LogListingApproved(ILogger logger, Guid sellerId, Guid listingId, string title);

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "Listing needs revision notification queued: SellerId={SellerId}, ListingId={ListingId}, Title={Title}")]
    private static partial void LogListingNeedsRevision(ILogger logger, Guid sellerId, Guid listingId, string title);

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "Listing rejected notification queued: SellerId={SellerId}, ListingId={ListingId}, Title={Title}")]
    private static partial void LogListingRejected(ILogger logger, Guid sellerId, Guid listingId, string title);

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "Listing suspended by reports notification queued: SellerId={SellerId}, ListingId={ListingId}, Title={Title}, OpenReports={OpenReportsCount}")]
    private static partial void LogListingSuspendedByReports(ILogger logger, Guid sellerId, Guid listingId, string title, int openReportsCount);

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "Failed to send listing moderation email for ListingId={ListingId}, SellerId={SellerId}")]
    private static partial void LogNotificationEmailFailed(ILogger logger, Exception ex, Guid listingId, Guid sellerId);
}
