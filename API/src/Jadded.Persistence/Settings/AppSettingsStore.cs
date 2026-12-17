using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Settings;

namespace Jadded.Persistence.Settings;

internal sealed class AppSettingsStore(
    IServiceScopeFactory scopeFactory,
    IMemoryCache cache,
    TimeProvider timeProvider) : IAppSettingsStore
{
    private static readonly TimeSpan CacheTtl = TimeSpan.FromSeconds(15);

    public async Task<string?> GetRawAsync(string key, CancellationToken ct = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(key);
        var cacheKey = CacheKey(key);
        if (cache.TryGetValue<string?>(cacheKey, out var cached))
        {
            return cached;
        }

        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();
        var raw = await db.AppSettings
            .AsNoTracking()
            .Where(x => x.Key == key)
            .Select(x => x.ValueJson)
            .FirstOrDefaultAsync(ct);

        cache.Set(
            cacheKey,
            raw,
            new MemoryCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = CacheTtl,
                Size = 1,
            });
        return raw;
    }

    public async Task<T?> GetAsync<T>(string key, CancellationToken ct = default)
    {
        var raw = await GetRawAsync(key, ct);
        if (string.IsNullOrWhiteSpace(raw))
        {
            return default;
        }

        try
        {
            return JsonSerializer.Deserialize<T>(raw);
        }
        catch (JsonException)
        {
            return default;
        }
    }

    public async Task SetAsync<T>(string key, T value, CancellationToken ct = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(key);
        var json = JsonSerializer.Serialize(value);
        var now = timeProvider.GetUtcNow().UtcDateTime;

        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();
        var existing = await db.AppSettings.FirstOrDefaultAsync(x => x.Key == key, ct);
        if (existing is null)
        {
            db.AppSettings.Add(new AppSettingRecord
            {
                Key = key,
                ValueJson = json,
                UpdatedAt = now,
            });
        }
        else
        {
            existing.ValueJson = json;
            existing.UpdatedAt = now;
        }

        await db.SaveChangesAsync(ct);
        cache.Remove(CacheKey(key));
    }

    private static string CacheKey(string key) => $"app-setting:{key}";
}
