using System.Collections.Concurrent;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Persistence.Security;

internal sealed class CachedAccessTokenStateCheck(
    IServiceScopeFactory scopeFactory,
    IMemoryCache cache,
    TimeProvider timeProvider) : IAccessTokenStateCheck
{
    private static readonly TimeSpan CacheTtl = TimeSpan.FromSeconds(30);
    private readonly ConcurrentDictionary<Guid, long> _userVersions = new();

    public async Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default)
    {
        var version = _userVersions.GetValueOrDefault(userId);
        var key = $"token-state:{userId:N}:v{version}:{(sessionId.HasValue ? sessionId.Value.ToString("N") : "none")}";
        if (cache.TryGetValue<bool>(key, out var cached))
        {
            return cached;
        }

        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var isActive = sessionId.HasValue
            ? await db.Users
                .AsNoTracking()
                .Where(u => u.Id == userId && u.IsActive && !u.IsBanned)
                .AnyAsync(
                    u => db.RefreshTokens.Any(
                        t => t.Id == sessionId.Value
                             && t.UserId == u.Id
                             && t.RevokedAt == null
                             && t.ExpiresAt > now),
                    ct)
            : await db.Users
                .AsNoTracking()
                .AnyAsync(u => u.Id == userId && u.IsActive && !u.IsBanned, ct);

        cache.Set(
            key,
            isActive,
            new MemoryCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = CacheTtl,
                Size = 1,
            });

        return isActive;
    }

    public void InvalidateUser(Guid userId) =>
        _userVersions.AddOrUpdate(userId, 1L, static (_, current) => current + 1);
}
