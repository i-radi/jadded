using System.Globalization;
using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Integrations;
using Jadded.Application.Notifications;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Subscriptions;

public static class SubscriptionPushTypes
{
    public const string Activated = "subscription_activated";
    public const string PaymentProofRejected = "payment_proof_rejected";
    public const string Expiring = "subscription_expiring";
    public const string Expired = "subscription_expired";
}

public interface ISubscriptionNotificationDispatcher
{
    Task NotifyActivatedAsync(Guid userId, Guid subscriptionId, string planNameAr, string planNameEn, DateTime endsAt, CancellationToken cancellationToken);
    Task NotifyPaymentProofRejectedAsync(Guid userId, Guid subscriptionId, string reason, CancellationToken cancellationToken);
    Task NotifyExpiringAsync(Guid userId, Guid subscriptionId, string planNameAr, string planNameEn, DateTime endsAt, CancellationToken cancellationToken);
    Task NotifyExpiredAsync(Guid userId, Guid subscriptionId, string planNameAr, string planNameEn, CancellationToken cancellationToken);
}

/// <summary>
/// Sends each subscription event as an email plus a push to every device of the user. Delivery is
/// best effort: a failing channel is logged and never fails the business operation.
/// </summary>
public sealed partial class SubscriptionNotificationDispatcher(
    IApplicationDBContext db,
    IEmailSender emailSender,
    IPushSender pushSender,
    ILogger<SubscriptionNotificationDispatcher> logger) : ISubscriptionNotificationDispatcher
{
    private sealed record Content(string Subject, string Body);

    public Task NotifyActivatedAsync(Guid userId, Guid subscriptionId, string planNameAr, string planNameEn, DateTime endsAt, CancellationToken cancellationToken) =>
        DispatchAsync(
            userId,
            subscriptionId,
            SubscriptionPushTypes.Activated,
            isArabic => isArabic
                ? new Content("تم تفعيل اشتراكك - جَدِّد", $"تم تفعيل باقة «{planNameAr}» وهي سارية حتى {FormatDate(endsAt)}.")
                : new Content("Your Jadded plan is active", $"Your {planNameEn} plan is active until {FormatDate(endsAt)}."),
            cancellationToken);

    public Task NotifyPaymentProofRejectedAsync(Guid userId, Guid subscriptionId, string reason, CancellationToken cancellationToken) =>
        DispatchAsync(
            userId,
            subscriptionId,
            SubscriptionPushTypes.PaymentProofRejected,
            isArabic => isArabic
                ? new Content("تعذّر تأكيد التحويل - جَدِّد", $"لم نتمكن من تأكيد إثبات الدفع. السبب: {reason}")
                : new Content("We could not confirm your transfer", $"Your payment proof was rejected. Reason: {reason}"),
            cancellationToken);

    public Task NotifyExpiringAsync(Guid userId, Guid subscriptionId, string planNameAr, string planNameEn, DateTime endsAt, CancellationToken cancellationToken) =>
        DispatchAsync(
            userId,
            subscriptionId,
            SubscriptionPushTypes.Expiring,
            isArabic => isArabic
                ? new Content("اشتراكك ينتهي قريباً - جَدِّد", $"باقة «{planNameAr}» تنتهي في {FormatDate(endsAt)}. جدّد اشتراكك للحفاظ على مزاياك.")
                : new Content("Your Jadded plan ends soon", $"Your {planNameEn} plan ends on {FormatDate(endsAt)}. Renew to keep your benefits."),
            cancellationToken);

    public Task NotifyExpiredAsync(Guid userId, Guid subscriptionId, string planNameAr, string planNameEn, CancellationToken cancellationToken) =>
        DispatchAsync(
            userId,
            subscriptionId,
            SubscriptionPushTypes.Expired,
            isArabic => isArabic
                ? new Content("انتهى اشتراكك - جَدِّد", $"انتهت باقة «{planNameAr}». إعلاناتك المنشورة تبقى حتى موعد انتهائها، وعُدت إلى الباقة المجانية.")
                : new Content("Your Jadded plan has ended", $"Your {planNameEn} plan has ended. Published listings stay live until they expire, and you are back on the free plan."),
            cancellationToken);

    private async Task DispatchAsync(
        Guid userId,
        Guid subscriptionId,
        string pushType,
        Func<bool, Content> build,
        CancellationToken cancellationToken)
    {
        // Same recipient rule as listing notifications: nothing for banned, inactive or deleted users.
        var email = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId && u.IsActive && !u.IsBanned && !u.IsDeleted)
            .Select(u => u.Email)
            .FirstOrDefaultAsync(cancellationToken);
        if (email is null)
        {
            return;
        }

        var isArabic = await db.PreferredLanguageOfAsync(userId, cancellationToken) == UserLanguages.Arabic;
        var content = build(isArabic);

        try
        {
            if (!string.IsNullOrWhiteSpace(email))
            {
                var encoded = WebUtility.HtmlEncode(content.Body);
                var html = isArabic
                    ? $"<html lang=\"ar\" dir=\"rtl\"><body style=\"font-family:Arial,sans-serif;direction:rtl;\"><p>{encoded}</p></body></html>"
                    : $"<html lang=\"en\" dir=\"ltr\"><body style=\"font-family:Arial,sans-serif;direction:ltr;\"><p>{encoded}</p></body></html>";
                await emailSender.SendAsync(new EmailMessage(email, content.Subject, content.Body, html), cancellationToken);
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogEmailFailed(logger, ex, pushType, subscriptionId);
        }

        try
        {
            var tokens = await db.DevicePushTokens
                .Where(t => t.UserId == userId)
                .ToListAsync(cancellationToken);
            if (tokens.Count == 0)
            {
                return;
            }

            var data = new Dictionary<string, string>(StringComparer.Ordinal)
            {
                ["type"] = pushType,
                ["subscriptionId"] = subscriptionId.ToString(),
            };
            var messages = tokens
                .Select(t => new PushMessage(t.Token, content.Subject, content.Body, data))
                .ToList();

            var invalid = await pushSender.SendAsync(messages, cancellationToken);
            if (invalid.Count > 0)
            {
                var invalidSet = invalid.ToHashSet(StringComparer.Ordinal);
                db.DevicePushTokens.RemoveRange(tokens.Where(t => invalidSet.Contains(t.Token)));
                await db.SaveChangesAsync(cancellationToken);
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogPushFailed(logger, ex, pushType, subscriptionId);
        }
    }

    private static string FormatDate(DateTime utc) => utc.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Failed to send subscription email {PushType} for SubscriptionId={SubscriptionId}")]
    private static partial void LogEmailFailed(ILogger logger, Exception ex, string pushType, Guid subscriptionId);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Failed to send subscription push {PushType} for SubscriptionId={SubscriptionId}")]
    private static partial void LogPushFailed(ILogger logger, Exception ex, string pushType, Guid subscriptionId);
}
