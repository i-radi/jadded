using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;

namespace Jadded.Application.Features.AdminAlerts;

/// <summary>Pending-work digest settings. Defaults equal the rows seeded by migration 0023.</summary>
public sealed record AlertSettingsDto(
    bool DigestEnabled,
    int PendingListingHours,
    int PendingReportHours,
    int PendingProofHours,
    int DigestMinIntervalHours);

public static class AlertSettings
{
    public const string DigestEnabledKey = "Alerts.DigestEnabled";
    public const string PendingListingHoursKey = "Alerts.PendingListingHours";
    public const string PendingReportHoursKey = "Alerts.PendingReportHours";
    public const string PendingProofHoursKey = "Alerts.PendingProofHours";
    public const string DigestMinIntervalHoursKey = "Alerts.DigestMinIntervalHours";
    public const string LastDigestSentAtKey = "Alerts.LastDigestSentAt";

    public const int MinHours = 1;
    public const int MaxHours = 168;

    public static async Task<AlertSettingsDto> ReadAsync(IAppSettingsStore store, CancellationToken ct) =>
        new(
            await store.GetBoolAsync(DigestEnabledKey, true, ct),
            await store.GetPositiveIntAsync(PendingListingHoursKey, 12, ct),
            await store.GetPositiveIntAsync(PendingReportHoursKey, 12, ct),
            await store.GetPositiveIntAsync(PendingProofHoursKey, 6, ct),
            await store.GetPositiveIntAsync(DigestMinIntervalHoursKey, 6, ct));
}
