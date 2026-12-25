using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;
using Jadded.Application.Notifications;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.AdminAlerts;

/// <summary>
/// Mails every active admin one summary of overdue work, at most once per interval. The mail carries
/// counts, ages and admin links only, never names, phones or listing text.
/// </summary>
public sealed partial class PendingWorkDigestProcessor(
    IApplicationDBContext db,
    IAppSettingsStore settings,
    IEmailSender emailSender,
    IOptions<PublicWebOptions> publicWeb,
    TimeProvider timeProvider,
    ILogger<PendingWorkDigestProcessor> logger)
{
    /// <summary>The number of mails sent.</summary>
    public async Task<int> RunAsync(CancellationToken cancellationToken)
    {
        var options = await AlertSettings.ReadAsync(settings, cancellationToken);
        if (!options.DigestEnabled)
        {
            return 0;
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var lastSent = await settings.GetUtcDateTimeAsync(AlertSettings.LastDigestSentAtKey, cancellationToken);

        // A minute of slack, so an hourly trigger that fires slightly early does not skip a whole hour.
        if (lastSent is { } sentAt && now - sentAt < TimeSpan.FromHours(options.DigestMinIntervalHours) - TimeSpan.FromMinutes(1))
        {
            return 0;
        }

        var work = await PendingWork.ReadAsync(db, options, now, cancellationToken);
        if (!work.Any)
        {
            return 0;
        }

        var admins = await db.Users
            .AsNoTracking()
            .Where(u => u.Role == UserRoles.Admin && u.IsActive && !u.IsBanned && u.Email != "")
            .Select(u => new { u.Id, u.Email, u.PreferredLanguage })
            .ToListAsync(cancellationToken);
        if (admins.Count == 0)
        {
            LogNoAdmin(logger);
            return 0;
        }

        var sent = 0;
        foreach (var admin in admins)
        {
            try
            {
                await emailSender.SendAsync(Compose(admin.Email, admin.PreferredLanguage, work, now), cancellationToken);
                sent++;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogSendFailed(logger, ex, admin.Id);
            }
        }

        if (sent > 0)
        {
            await settings.SetValueAsync(AlertSettings.LastDigestSentAtKey, now.ToString("O"), cancellationToken);
        }

        return sent;
    }

    private EmailMessage Compose(string to, string language, PendingWork work, DateTime now)
    {
        var arabic = language != UserLanguages.English;
        var root = string.IsNullOrWhiteSpace(publicWeb.Value.BaseUrl) ? PublicWebOptions.DefaultBaseUrl : publicWeb.Value.BaseUrl.Trim();
        var lines = new List<string> { arabic ? "فيه شغل متأخر محتاج مراجعة:" : "Some work has been waiting too long:" };

        void Add(PendingItems items, string ar, string en, string path)
        {
            if (items.Count == 0 || items.OldestAt is not { } oldest)
            {
                return;
            }

            var hours = (int)(now - oldest).TotalHours;
            lines.Add(arabic
                ? $"- {ar}: {items.Count} (الأقدم من {hours} ساعة) {root.TrimEnd('/')}/admin/{path}"
                : $"- {en}: {items.Count} (oldest {hours} h) {root.TrimEnd('/')}/admin/{path}");
        }

        Add(work.Listings, "إعلانات في انتظار المراجعة", "Listings awaiting review", "moderation");
        Add(work.Reports, "إعلانات عليها بلاغات مفتوحة", "Listings with open reports", "reports");
        Add(work.Proofs, "إثباتات دفع في الانتظار", "Payment proofs awaiting review", "payments");

        return new EmailMessage(
            to,
            arabic ? "جَدِّد: شغل متأخر في لوحة الإدارة" : "Jadded: overdue admin work",
            string.Join('\n', lines));
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Overdue work exists but there is no active admin to mail")]
    private static partial void LogNoAdmin(ILogger logger);

    [LoggerMessage(Level = LogLevel.Error, Message = "The pending-work digest could not be sent to admin {AdminId}")]
    private static partial void LogSendFailed(ILogger logger, Exception exception, Guid adminId);
}
