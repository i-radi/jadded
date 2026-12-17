using Microsoft.Extensions.Configuration;
using RadiBoilerplate.Application.Notifications;

namespace RadiBoilerplate.Infrastructure.Email;

public static class EmailOptionsConfiguration
{
    public static void ApplyFallbacks(EmailOptions options, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(options);
        ArgumentNullException.ThrowIfNull(configuration);

        if (string.IsNullOrWhiteSpace(options.ResendApiKey))
        {
            options.ResendApiKey = configuration["RESEND_API_KEY"] ?? string.Empty;
        }

        if (string.IsNullOrWhiteSpace(options.Smtp.Password))
        {
            options.Smtp.Password = configuration["SMTP_PASSWORD"] ?? string.Empty;
        }

        if (string.IsNullOrWhiteSpace(options.TeamInbox))
        {
            options.TeamInbox = configuration["TEAM_INBOX"] ?? string.Empty;
        }
    }
}
