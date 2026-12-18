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

    public async Task<AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken ct = default)
    {
        var version = _userVersions.GetValueOrDefault(userId);
        var key = $"token-state:{userId:N}:v{version}:{(sessionId.HasValue ? sessionId.Value.ToString("N") : "none")}";
        if (cache.TryGetValue<AccessTokenState>(key, out var cached))
        {
            return cached;
        }

        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var user = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.IsActive, u.IsBanned })
            .FirstOrDefaultAsync(ct);

        AccessTokenState state;
        if (user is null)
        {
            state = AccessTokenState.SessionRevoked;
        }
        else if (user.IsBanned)
        {
            // Check IsBanned BEFORE RefreshTokens.RevokedAt so banned users get 403 USER_BANNED instead of 401.
            state = AccessTokenState.Banned;
        }
        else if (!user.IsActive)
        {
            state = AccessTokenState.Inactive;
        }
        else if (sessionId.HasValue)
        {
            var hasActiveSession = await db.RefreshTokens
                .AsNoTracking()
                .AnyAsync(
                    t => t.Id == sessionId.Value
                         && t.UserId == userId
                         && t.RevokedAt == null
                         && t.ExpiresAt > now,
                    ct);
            state = hasActiveSession ? AccessTokenState.Active : AccessTokenState.SessionRevoked;
        }
        else
        {
            state = AccessTokenState.Active;
        }

        cache.Set(
            key,
            state,
            new MemoryCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = CacheTtl,
                Size = 1,
            });

        return state;
    }

    public async Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) =>
        await CheckAsync(userId, sessionId, ct) == AccessTokenState.Active;

    public void InvalidateUser(Guid userId) =>
        _userVersions.AddOrUpdate(userId, 1L, static (_, current) => current + 1);
}
