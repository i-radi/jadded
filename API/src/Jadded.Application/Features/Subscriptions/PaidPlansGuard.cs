using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Subscriptions;

/// <summary>
/// Closes every way of starting a purchase while paid plans are disabled (STORY-055). Webhooks and Admin
/// review of already-submitted proofs deliberately do not use it.
/// </summary>
internal static class PaidPlansGuard
{
    public static async Task<Response<T>?> RequireEnabledAsync<T>(
        ResponseHandler responses,
        IAppSettingsStore settings,
        CancellationToken ct) =>
        await settings.IsPaidPlansEnabledAsync(ct)
            ? null
            : responses.Forbidden<T>("Paid plans are not available yet. Jadded is free for now.", ApiErrorCodes.PaidPlansDisabled);
}
