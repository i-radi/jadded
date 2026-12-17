using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using RadiBoilerplate.Application.Notifications;
using RadiBoilerplate.Infrastructure.Email;

namespace RadiBoilerplate.Tests.Unit.Email;

public sealed class EmailSenderTests
{
    [Fact]
    public void EmailTemplates_FormatsArabicAndEnglishCodes()
    {
        var (enSubject, enBody) = EmailTemplates.ForCode(EmailCodePurpose.PasswordReset, "482910", 10, "en-US");
        Assert.Contains("RadiBoilerplate", enSubject, StringComparison.Ordinal);
        Assert.Contains("482910", enBody, StringComparison.Ordinal);

        var (arSubject, arBody) = EmailTemplates.ForCode(EmailCodePurpose.EmailVerification, "991122", 10, "ar-EG");
        Assert.Contains("RadiBoilerplate", arSubject, StringComparison.Ordinal);
        Assert.Contains("991122", arBody, StringComparison.Ordinal);
    }

    [Fact]
    public void EmailOptionsConfiguration_AppliesEnvFallbacks()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["RESEND_API_KEY"] = "re_test_123",
                ["SMTP_PASSWORD"] = "smtp_pass_123",
                ["TEAM_INBOX"] = "ops@example.com",
            })
            .Build();

        var options = new EmailOptions();
        EmailOptionsConfiguration.ApplyFallbacks(options, config);

        Assert.Equal("re_test_123", options.ResendApiKey);
        Assert.Equal("smtp_pass_123", options.Smtp.Password);
        Assert.Equal("ops@example.com", options.TeamInbox);
    }

    [Fact]
    public async Task TeamNotifier_DelegatesToConfiguredEmailSender()
    {
        var spy = new SpyEmailSender();
        var notifier = new EmailTeamNotifier(
            spy,
            Options.Create(new EmailOptions { TeamInbox = "admin@example.com" }),
            NullLogger<EmailTeamNotifier>.Instance);

        await notifier.NotifyAsync("payment_alert", "Webhook issue", "Details here");

        Assert.Single(spy.SentMessages);
        Assert.Equal("admin@example.com", spy.SentMessages[0].To);
        Assert.Contains("[payment_alert]", spy.SentMessages[0].Subject, StringComparison.Ordinal);
    }

    private sealed class SpyEmailSender : IEmailSender
    {
        public List<EmailMessage> SentMessages { get; } = [];

        public Task SendAsync(EmailMessage message, CancellationToken ct = default)
        {
            SentMessages.Add(message);
            return Task.CompletedTask;
        }

        public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default) =>
            Task.CompletedTask;
    }
}
