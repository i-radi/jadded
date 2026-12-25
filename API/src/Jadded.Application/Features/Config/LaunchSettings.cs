using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;

namespace Jadded.Application.Features.Config;

/// <summary>Free launch mode settings (STORY-055). Defaults equal the rows seeded by migration 0014.</summary>
public static class LaunchSettings
{
    public const string PaidPlansEnabledKey = "Subscriptions.PaidPlansEnabled";
    public const string FreeLimitIndividualKey = "Listings.FreeLimitIndividual";
    public const string FreeLimitMerchantKey = "Listings.FreeLimitMerchant";
    public const string FreeDurationDaysKey = "Listings.FreeDurationDays";
    public const string IndividualsOnlyDefaultKey = "Discovery.IndividualsOnlyDefault";

    public const string MinVersionIosKey = "Mobile.MinVersionIos";
    public const string MinVersionAndroidKey = "Mobile.MinVersionAndroid";
    public const string StoreUrlIosKey = "Mobile.StoreUrlIos";
    public const string StoreUrlAndroidKey = "Mobile.StoreUrlAndroid";

    public const string VideoMaxSecondsKey = "Listings.VideoMaxSeconds";
    public const string VideoMaxMbKey = "Listings.VideoMaxMb";
    public const int DefaultVideoMaxSeconds = 30;
    public const int MinVideoSeconds = 5;
    public const int MaxVideoSeconds = 60;
    public const int DefaultVideoMaxMb = 25;
    public const int MinVideoMb = 1;
    public const int MaxVideoMb = 25;

    public const bool DefaultPaidPlansEnabled = false;
    public const int DefaultFreeLimitIndividual = 5;
    public const int DefaultFreeLimitMerchant = 3;
    public const int DefaultFreeDurationDays = 30;
    public const bool DefaultIndividualsOnlyDefault = false;

    public const int MinFreeLimit = 1;
    public const int MaxFreeLimit = 100;
    public const int MinFreeDurationDays = 1;
    public const int MaxFreeDurationDays = 365;

    public static Task<bool> IsPaidPlansEnabledAsync(this IAppSettingsStore store, CancellationToken ct) =>
        store.GetBoolAsync(PaidPlansEnabledKey, DefaultPaidPlansEnabled, ct);

    /// <summary>
    /// Whether a stored boost flag may be shown as "featured". For DTO builders that only have the database;
    /// call it only for a listing whose flag is set, so the common case costs no query.
    /// </summary>
    public static async Task<bool> IsPaidPlansEnabledAsync(IApplicationDBContext db, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(db);

        var raw = await db.AppSettings
            .AsNoTracking()
            .Where(x => x.Key == PaidPlansEnabledKey)
            .Select(x => x.ValueJson)
            .FirstOrDefaultAsync(ct);
        return AppSettingValues.ParseBool(raw, DefaultPaidPlansEnabled);
    }

    public static async Task<(int MaxSeconds, int MaxMb)> ReadVideoLimitsAsync(IAppSettingsStore store, CancellationToken ct) =>
        (Math.Clamp(await store.GetPositiveIntAsync(VideoMaxSecondsKey, DefaultVideoMaxSeconds, ct), MinVideoSeconds, MaxVideoSeconds),
         Math.Clamp(await store.GetPositiveIntAsync(VideoMaxMbKey, DefaultVideoMaxMb, ct), MinVideoMb, MaxVideoMb));

    public static async Task<PublicConfigDto> ReadAsync(IAppSettingsStore store, CancellationToken ct)
    {
        var video = await ReadVideoLimitsAsync(store, ct);
        return new(
            await store.IsPaidPlansEnabledAsync(ct),
            await store.GetBoolAsync(IndividualsOnlyDefaultKey, DefaultIndividualsOnlyDefault, ct),
            await store.GetPositiveIntAsync(FreeLimitIndividualKey, DefaultFreeLimitIndividual, ct),
            await store.GetPositiveIntAsync(FreeLimitMerchantKey, DefaultFreeLimitMerchant, ct),
            await store.GetPositiveIntAsync(FreeDurationDaysKey, DefaultFreeDurationDays, ct),
            await store.GetOptionalAsync(MinVersionIosKey, ct),
            await store.GetOptionalAsync(MinVersionAndroidKey, ct),
            await store.GetOptionalAsync(StoreUrlIosKey, ct),
            await store.GetOptionalAsync(StoreUrlAndroidKey, ct),
            VideoMaxSeconds: video.MaxSeconds,
            VideoMaxMb: video.MaxMb);
    }

    /// <summary>Null when the setting is missing or empty.</summary>
    private static async Task<string?> GetOptionalAsync(this IAppSettingsStore store, string key, CancellationToken ct)
    {
        var value = await store.GetStringAsync(key, string.Empty, ct);
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}

public sealed record PublicConfigDto(
    bool PaidPlansEnabled,
    bool IndividualsOnlyDefault,
    int FreeLimitIndividual,
    int FreeLimitMerchant,
    int FreeDurationDays,
    string? MinVersionIos = null,
    string? MinVersionAndroid = null,
    string? StoreUrlIos = null,
    string? StoreUrlAndroid = null,
    string TermsVersion = LegalDocuments.CurrentVersion,
    int VideoMaxSeconds = LaunchSettings.DefaultVideoMaxSeconds,
    int VideoMaxMb = LaunchSettings.DefaultVideoMaxMb);
