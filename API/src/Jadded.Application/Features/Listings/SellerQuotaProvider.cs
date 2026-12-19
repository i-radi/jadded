using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Listings;

public sealed record SellerQuota(string PlanCode, int MaxActiveListings, int ListingDurationDays);

public interface ISellerQuotaProvider
{
    Task<SellerQuota> GetQuotaAsync(Guid sellerId, CancellationToken ct);
}

public sealed class DefaultSellerQuotaProvider(IApplicationDBContext db) : ISellerQuotaProvider
{
    public const string DefaultMaxActiveKey = "Listings.DefaultMaxActive";
    public const string DefaultDurationDaysKey = "Listings.DefaultDurationDays";

    public async Task<SellerQuota> GetQuotaAsync(Guid sellerId, CancellationToken ct)
    {
        var keys = new[] { DefaultMaxActiveKey, DefaultDurationDaysKey };
        var settings = await db.AppSettings
            .AsNoTracking()
            .Where(s => keys.Contains(s.Key))
            .ToDictionaryAsync(s => s.Key, s => s.ValueJson, ct);

        var maxActive = ParsePositiveInt(settings.GetValueOrDefault(DefaultMaxActiveKey), 1);
        var durationDays = ParsePositiveInt(settings.GetValueOrDefault(DefaultDurationDaysKey), 30);

        return new SellerQuota("Starter", maxActive, durationDays);
    }

    private static int ParsePositiveInt(string? valueJson, int fallback)
    {
        if (string.IsNullOrWhiteSpace(valueJson))
        {
            return fallback;
        }

        try
        {
            using var doc = JsonDocument.Parse(valueJson);
            var root = doc.RootElement;

            if (root.ValueKind == JsonValueKind.Number && root.TryGetInt32(out var raw) && raw > 0)
            {
                return raw;
            }

            if (root.ValueKind == JsonValueKind.Object
                && root.TryGetProperty("value", out var prop)
                && prop.ValueKind == JsonValueKind.Number
                && prop.TryGetInt32(out var nested)
                && nested > 0)
            {
                return nested;
            }
        }
        catch (JsonException)
        {
            // Ignore malformed app_settings entry and fall back to default quota.
        }

        return fallback;
    }
}
