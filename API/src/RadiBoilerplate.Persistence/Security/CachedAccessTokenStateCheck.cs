using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.Persistence.Security;

internal sealed class CachedAccessTokenStateCheck(
    IServiceScopeFactory scopeFactory,
    IMemoryCache cache,
    TimeProvider timeProvider) : IAccessTokenStateCheck
{
    private static readonly TimeSpan CacheTtl = TimeSpan.FromSeconds(30);

    public async Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default)
    {
        var key = $"token-state:{userId:N}:{(sessionId.HasValue ? sessionId.Value.ToString("N") : "none")}";
        if (cache.TryGetValue<bool>(key, out var cached))
        {
            return cached;
        }

        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var userActive = await db.Users
            .AsNoTracking()
            .AnyAsync(u => u.Id == userId && u.IsActive, ct);

        if (!userActive)
        {
            cache.Set(key, false, CacheTtl);
            return false;
        }

        if (sessionId.HasValue)
        {
            var sessionValid = await db.RefreshTokens
                .AsNoTracking()
                .AnyAsync(t => t.Id == sessionId.Value && t.UserId == userId && t.RevokedAt == null && t.ExpiresAt > now, ct);

            if (!sessionValid)
            {
                cache.Set(key, false, CacheTtl);
                return false;
            }
        }

        cache.Set(key, true, CacheTtl);
        return true;
    }
}
