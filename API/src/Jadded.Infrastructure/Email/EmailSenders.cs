using System.Net;
using System.Net.Mail;
using System.Text;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Jadded.Application.Notifications;
using Jadded.Infrastructure.Http;

namespace Jadded.Infrastructure.Email;

internal sealed partial class SmtpEmailSender(
    IOptions<EmailOptions> options,
    ILogger<SmtpEmailSender> logger) : IEmailSender
{
    public async Task SendAsync(EmailMessage message, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(message);
        var settings = options.Value;
        var smtp = settings.Smtp;
        if (string.IsNullOrWhiteSpace(smtp.Host))
        {
            throw new InvalidOperationException("Email:Smtp:Host is required when Email:Provider is 'smtp'.");
        }

        using var mail = new MailMessage
        {
            From = new MailAddress(settings.From),
            Subject = message.Subject,
            SubjectEncoding = Encoding.UTF8,
            Body = string.IsNullOrWhiteSpace(message.HtmlBody) ? message.TextBody : message.HtmlBody,
            BodyEncoding = Encoding.UTF8,
            IsBodyHtml = !string.IsNullOrWhiteSpace(message.HtmlBody),
        };
        mail.To.Add(message.To);

        if (!string.IsNullOrWhiteSpace(message.HtmlBody) && !string.IsNullOrWhiteSpace(message.TextBody))
        {
            mail.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(message.TextBody, Encoding.UTF8, "text/plain"));
        }

        using var client = new SmtpClient(smtp.Host, smtp.Port)
        {
            EnableSsl = smtp.EnableSsl,
            Timeout = Math.Max(1_000, smtp.TimeoutMs),
        };

        if (!string.IsNullOrWhiteSpace(smtp.Username))
        {
            client.Credentials = new NetworkCredential(smtp.Username, smtp.Password);
        }

        await client.SendMailAsync(mail, ct);
        LogSent(logger, message.To, message.Subject);
    }

    public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default)
    {
        var (subject, text, html) = EmailTemplates.ForCodeWithHtml(purpose, code, 10, language);
        return SendAsync(new EmailMessage(toEmail, subject, text, html), ct);
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Sent SMTP email to {To} with subject '{Subject}'")]
    private static partial void LogSent(ILogger logger, string to, string subject);
}

internal sealed partial class ResendEmailSender(
    IResendRefitApi api,
    IOptions<EmailOptions> options,
    ILogger<ResendEmailSender> logger) : IEmailSender
{
    public async Task SendAsync(EmailMessage message, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(message);
        var settings = options.Value;
        if (string.IsNullOrWhiteSpace(settings.ResendApiKey))
        {
            throw new InvalidOperationException("Email:ResendApiKey (or RESEND_API_KEY) is required when Email:Provider is 'resend'.");
        }

        var payload = new Dictionary<string, object?>
        {
            ["from"] = settings.From,
            ["to"] = new[] { message.To },
            ["subject"] = message.Subject,
            ["text"] = message.TextBody,
        };

        if (!string.IsNullOrWhiteSpace(message.HtmlBody))
        {
            payload["html"] = message.HtmlBody;
        }

        using var response = await api.SendEmailAsync($"Bearer {settings.ResendApiKey}", payload, ct);
        response.EnsureSuccessStatusCode();
        LogSent(logger, message.To, message.Subject);
    }

    public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default)
    {
        var (subject, text, html) = EmailTemplates.ForCodeWithHtml(purpose, code, 10, language);
        return SendAsync(new EmailMessage(toEmail, subject, text, html), ct);
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Sent Resend email to {To} with subject '{Subject}'")]
    private static partial void LogSent(ILogger logger, string to, string subject);
}

internal sealed partial class LoggingEmailSender(ILogger<LoggingEmailSender> logger) : IEmailSender
{
    public Task SendAsync(EmailMessage message, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(message);
        LogMessage(logger, message.To, message.Subject);
        return Task.CompletedTask;
    }

    public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default)
    {
        LogCode(logger, purpose, toEmail, code);
        return Task.CompletedTask;
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "DEV ONLY: Email to {To} | Subject='{Subject}'")]
    private static partial void LogMessage(ILogger logger, string to, string subject);

    [LoggerMessage(Level = LogLevel.Warning, Message = "DEV ONLY: {Purpose} code for {Email} is {Code}")]
    private static partial void LogCode(ILogger logger, EmailCodePurpose purpose, string email, string code);
}

internal sealed class NoOpEmailSender : IEmailSender
{
    public Task SendAsync(EmailMessage message, CancellationToken ct = default) => Task.CompletedTask;

    public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default) =>
        Task.CompletedTask;
}

internal sealed partial class EmailTeamNotifier(
    IEmailSender emailSender,
    IOptions<EmailOptions> options,
    ILogger<EmailTeamNotifier> logger) : ITeamNotifier
{
    public async Task NotifyAsync(string eventKey, string subject, string details, CancellationToken ct = default)
    {
        var inbox = options.Value.TeamInbox;
        if (string.IsNullOrWhiteSpace(inbox))
        {
            return;
        }

        try
        {
            await emailSender.SendAsync(new EmailMessage(inbox, $"[{eventKey}] {subject}", details), ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogFailed(logger, ex, eventKey);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Failed to send team notification for {EventKey}")]
    private static partial void LogFailed(ILogger logger, Exception ex, string eventKey);
}
