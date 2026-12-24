using System.Globalization;
using System.Text.Json;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Subscriptions;

/// <summary>Keys of the <c>app_settings</c> rows behind subscriptions, payments and WhatsApp OTP.</summary>
public static class SubscriptionSettingKeys
{
    public const string LaunchPromoEnabled = "Subscriptions.LaunchPromoEnabled";
    public const string LaunchPromoPlanCode = "Subscriptions.LaunchPromoPlanCode";
    public const string LaunchPromoEndsAt = "Subscriptions.LaunchPromoEndsAt";
    public const string SingleBoostPriceEgp = "Subscriptions.SingleBoostPriceEgp";
    public const string RequireWhatsAppOtpOnFirstListing = "Auth.RequireWhatsAppOtpOnFirstListing";
    public const string InstaPayAddress = "Payment.InstaPayAddress";
    public const string InstaPayBeneficiary = "Payment.InstaPayBeneficiary";
    public const string VodafoneCashNumber = "Payment.VodafoneCashNumber";
    public const string ManualReviewSlaTextAr = "Payment.ManualReviewSlaTextAr";
    public const string ManualReviewSlaTextEn = "Payment.ManualReviewSlaTextEn";
    public const string DefaultMaxActiveListings = "Listings.DefaultMaxActive";
    public const string DefaultListingDurationDays = "Listings.DefaultDurationDays";

    public const string DefaultLaunchPromoPlanCode = "home_refresh";
    public const decimal DefaultSingleBoostPriceEgp = 50m;
    public const string DefaultManualReviewSlaTextAr = "خلال ٢–١٢ ساعة";
    public const string DefaultManualReviewSlaTextEn = "Within 2–12 hours";
}

/// <summary>
/// Typed access to <c>app_settings</c> values stored as <c>{"value": ...}</c> (a bare JSON value is
/// accepted too, for rows written before that convention).
/// </summary>
public static class AppSettingValues
{
    public static async Task<bool> GetBoolAsync(this IAppSettingsStore store, string key, bool fallback, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(store);
        return ParseBool(await store.GetRawAsync(key, ct), fallback);
    }

    /// <summary>Reads a boolean from a raw <c>app_settings.value_json</c>.</summary>
    public static bool ParseBool(string? raw, bool fallback) =>
        Unwrap(raw) switch
        {
            { ValueKind: JsonValueKind.True } => true,
            { ValueKind: JsonValueKind.False } => false,
            { ValueKind: JsonValueKind.String } s when bool.TryParse(s.GetString(), out var parsed) => parsed,
            _ => fallback,
        };

    public static async Task<string> GetStringAsync(this IAppSettingsStore store, string key, string fallback, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(store);
        return Unwrap(await store.GetRawAsync(key, ct)) is { ValueKind: JsonValueKind.String } s
            ? s.GetString() ?? fallback
            : fallback;
    }

    public static async Task<decimal> GetDecimalAsync(this IAppSettingsStore store, string key, decimal fallback, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(store);
        return Unwrap(await store.GetRawAsync(key, ct)) switch
        {
            { ValueKind: JsonValueKind.Number } n when n.TryGetDecimal(out var parsed) => parsed,
            { ValueKind: JsonValueKind.String } s when decimal.TryParse(s.GetString(), NumberStyles.Number, CultureInfo.InvariantCulture, out var parsed) => parsed,
            _ => fallback,
        };
    }

    public static async Task<int> GetPositiveIntAsync(this IAppSettingsStore store, string key, int fallback, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(store);
        return Unwrap(await store.GetRawAsync(key, ct)) is { ValueKind: JsonValueKind.Number } n
               && n.TryGetInt32(out var parsed)
               && parsed > 0
            ? parsed
            : fallback;
    }

    public static async Task<DateTime?> GetUtcDateTimeAsync(this IAppSettingsStore store, string key, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(store);
        return Unwrap(await store.GetRawAsync(key, ct)) is { ValueKind: JsonValueKind.String } s
               && DateTime.TryParse(
                   s.GetString(),
                   CultureInfo.InvariantCulture,
                   DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal,
                   out var parsed)
            ? DateTime.SpecifyKind(parsed, DateTimeKind.Utc)
            : null;
    }

    public static Task SetValueAsync<T>(this IAppSettingsStore store, string key, T value, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(store);
        return store.SetAsync(key, new Dictionary<string, T> { ["value"] = value }, ct);
    }

    private static JsonElement? Unwrap(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        try
        {
            using var doc = JsonDocument.Parse(raw);
            var root = doc.RootElement;
            if (root.ValueKind == JsonValueKind.Object)
            {
                return root.TryGetProperty("value", out var value) ? value.Clone() : null;
            }

            return root.Clone();
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
