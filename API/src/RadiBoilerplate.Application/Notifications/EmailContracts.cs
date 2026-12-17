namespace RadiBoilerplate.Application.Notifications;

public sealed class EmailOptions
{
    public const string SectionName = "Email";

    /// <summary>Supported values: <c>log</c> (dev only), <c>smtp</c>, <c>resend</c>, or <c>noop</c>.</summary>
    public string Provider { get; set; } = "log";

    public string From { get; set; } = "RadiBoilerplate <no-reply@example.com>";
    public string TeamInbox { get; set; } = string.Empty;
    public string ResendApiKey { get; set; } = string.Empty;
    public SmtpOptions Smtp { get; set; } = new();
}

public sealed class SmtpOptions
{
    public string Host { get; set; } = string.Empty;
    public int Port { get; set; } = 587;
    public string Username { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public bool EnableSsl { get; set; } = true;
    public int TimeoutMs { get; set; } = 15_000;
}

public sealed record EmailMessage(
    string To,
    string Subject,
    string TextBody,
    string? HtmlBody = null);

public enum EmailCodePurpose
{
    EmailVerification,
    PasswordReset,
    LoginOtp,
}

public interface IEmailSender
{
    Task SendAsync(EmailMessage message, CancellationToken ct = default);
    Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default);
}

public interface ITeamNotifier
{
    Task NotifyAsync(string eventKey, string subject, string details, CancellationToken ct = default);
}
