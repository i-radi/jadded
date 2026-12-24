using Microsoft.Extensions.Logging;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Notifications;

namespace Jadded.Application.Features.Auth;

/// <summary>Tells the account owner their password was changed (after a reset or a change).</summary>
public sealed partial class PasswordChangedNotifier(
    IEmailSender emailSender,
    IRequestHeaderAccessor headerAccessor,
    ILogger<PasswordChangedNotifier> logger)
{
    public async Task TrySendAsync(Guid userId, string toEmail, CancellationToken cancellationToken)
    {
        try
        {
            var acceptLanguage = headerAccessor.GetHeader("Accept-Language");
            var isArabic = string.IsNullOrWhiteSpace(acceptLanguage)
                || acceptLanguage.Trim().StartsWith("ar", StringComparison.OrdinalIgnoreCase);

            var (subject, text) = isArabic
                ? (
                    "تم تغيير كلمة السر - Jadded",
                    "تم تغيير كلمة السر لحسابك في جَدِّد.\nلو مش انت اللي غيرتها، استخدم \"نسيت كلمة السر\" فورًا عشان تعمل كلمة سر جديدة.")
                : (
                    "Your Jadded password was changed",
                    "The password of your Jadded account was changed.\nIf this was not you, use \"Forgot password\" right away to set a new one.");

            var (lang, dir) = isArabic ? ("ar", "rtl") : ("en", "ltr");
            var body = System.Net.WebUtility.HtmlEncode(text).Replace("\n", "<br />", StringComparison.Ordinal);
            var html = $"<html lang=\"{lang}\" dir=\"{dir}\"><body style=\"font-family:Arial,sans-serif;direction:{dir};\"><p>{body}</p></body></html>";

            await emailSender.SendAsync(new EmailMessage(toEmail, subject, text, html), cancellationToken);
        }
        catch (Exception ex)
        {
            // The password is already changed; a mail failure must not turn that into an error.
            LogSendFailed(logger, ex, userId);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Failed to send password changed email for user {UserId}")]
    private static partial void LogSendFailed(ILogger logger, Exception ex, Guid userId);
}
