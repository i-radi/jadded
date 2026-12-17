using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Pipeline;

namespace RadiBoilerplate.Persistence;

public sealed partial class OperationLockManager(
    IServiceScopeFactory scopeFactory,
    TimeProvider clock,
    ILogger<OperationLockManager> logger) : IOperationLockManager
{
    private static readonly Lock InMemoryGate = new();
    private const string JobKeyPrefix = "JOB:";

    private static bool IsJobKey(string normalizedKey) =>
        normalizedKey.StartsWith(JobKeyPrefix, StringComparison.Ordinal);

    public async Task<OperationLockHandle> TryAcquireAsync(
        string operationKey,
        TimeSpan ttl,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(operationKey);

        var normalizedKey = operationKey.Trim().ToUpperInvariant();
        var effectiveDuration = ttl > TimeSpan.Zero ? ttl : TimeSpan.FromSeconds(30);
        var nowUtc = clock.GetUtcNow().UtcDateTime;
        var expiresAtUtc = nowUtc.Add(effectiveDuration);
        var owner = $"{Environment.MachineName}:{Guid.NewGuid():N}";

        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();

        if (db is DbContext efDb && efDb.Database.IsRelational())
        {
            var rowsAffected = await efDb.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO public.operation_locks
                    (operation_key, owner_instance, expires_at, created_at, updated_at, is_deleted)
                VALUES
                    ({normalizedKey}, {owner}, {expiresAtUtc}, {nowUtc}, {nowUtc}, false)
                ON CONFLICT (operation_key) DO UPDATE
                SET owner_instance = EXCLUDED.owner_instance,
                    expires_at = EXCLUDED.expires_at,
                    created_at = EXCLUDED.created_at,
                    updated_at = EXCLUDED.updated_at,
                    is_deleted = false,
                    deleted_at = NULL
                WHERE public.operation_locks.expires_at <= {nowUtc}
                   OR public.operation_locks.is_deleted = true
                """, cancellationToken);

            var acquired = rowsAffected == 1;
            if (!acquired)
            {
                LogBusy(logger, normalizedKey);
            }

            return new OperationLockHandle(normalizedKey, owner, acquired);
        }

        lock (InMemoryGate)
        {
            var existing = db.OperationLocks.IgnoreQueryFilters()
                .FirstOrDefault(l => l.OperationKey == normalizedKey);

            if (existing is not null && !existing.IsDeleted && existing.ExpiresAt > nowUtc)
            {
                LogBusy(logger, normalizedKey);
                return new OperationLockHandle(normalizedKey, owner, Acquired: false);
            }

            if (existing is not null)
            {
                existing.OwnerInstance = owner;
                existing.ExpiresAt = expiresAtUtc;
                existing.CreatedAt = nowUtc;
                existing.UpdatedAt = nowUtc;
                existing.IsDeleted = false;
                existing.DeletedAt = null;
            }
            else
            {
                db.OperationLocks.Add(new OperationLockRecord
                {
                    OperationKey = normalizedKey,
                    OwnerInstance = owner,
                    ExpiresAt = expiresAtUtc,
                    CreatedAt = nowUtc,
                    UpdatedAt = nowUtc
                });
            }

            db.SaveChangesAsync(cancellationToken).GetAwaiter().GetResult();
            return new OperationLockHandle(normalizedKey, owner, Acquired: true);
        }
    }

    public async Task ReleaseAsync(OperationLockHandle handle, CancellationToken cancellationToken = default)
    {
        if (!handle.Acquired)
        {
            return;
        }

        var nowUtc = clock.GetUtcNow().UtcDateTime;

        try
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();

            if (db is DbContext efDb && efDb.Database.IsRelational())
            {
                var existing = await db.OperationLocks.AsNoTracking()
                    .FirstOrDefaultAsync(
                        l => l.OperationKey == handle.OperationKey && l.OwnerInstance == handle.OwnerInstance,
                        cancellationToken);

                if (existing is not null && !IsJobKey(handle.OperationKey))
                {
                    db.OperationLockHistory.Add(new OperationLockHistoryRecord
                    {
                        Id = Guid.NewGuid(),
                        OperationKey = existing.OperationKey,
                        OwnerInstance = existing.OwnerInstance,
                        LockCreatedAt = existing.CreatedAt,
                        ReleasedAt = nowUtc,
                        DurationSeconds = (decimal)Math.Max(0, (nowUtc - existing.CreatedAt).TotalSeconds),
                        HasExpired = existing.ExpiresAt <= nowUtc,
                        CreatedAt = nowUtc,
                        UpdatedAt = nowUtc,
                    });
                    await db.SaveChangesAsync(cancellationToken);
                }

                await efDb.Database.ExecuteSqlInterpolatedAsync($"""
                    DELETE FROM public.operation_locks
                    WHERE operation_key = {handle.OperationKey}
                      AND owner_instance = {handle.OwnerInstance}
                    """, cancellationToken);
                return;
            }

            lock (InMemoryGate)
            {
                var row = db.OperationLocks.FirstOrDefault(
                    l => l.OperationKey == handle.OperationKey && l.OwnerInstance == handle.OwnerInstance);
                if (row is not null)
                {
                    db.OperationLocks.Remove(row);
                    db.SaveChangesAsync(cancellationToken).GetAwaiter().GetResult();
                }
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogReleaseFailed(logger, handle.OperationKey, ex);
        }
    }

    public async Task<int> PurgeExpiredLocksAsync(CancellationToken cancellationToken = default)
    {
        var nowUtc = clock.GetUtcNow().UtcDateTime;
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();

        if (db is DbContext efDb && efDb.Database.IsRelational())
        {
            return await db.OperationLocks
                .IgnoreQueryFilters()
                .Where(l => l.ExpiresAt <= nowUtc || l.IsDeleted)
                .ExecuteDeleteAsync(cancellationToken);
        }

        var expired = await db.OperationLocks
            .IgnoreQueryFilters()
            .Where(l => l.ExpiresAt <= nowUtc || l.IsDeleted)
            .ToListAsync(cancellationToken);

        if (expired.Count == 0)
        {
            return 0;
        }

        db.OperationLocks.RemoveRange(expired);
        await db.SaveChangesAsync(cancellationToken);
        return expired.Count;
    }

    [LoggerMessage(Level = LogLevel.Debug, Message = "Operation lock {OperationKey} is currently held by another instance")]
    private static partial void LogBusy(ILogger logger, string operationKey);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Failed to release operation lock {OperationKey}")]
    private static partial void LogReleaseFailed(ILogger logger, string operationKey, Exception ex);
}
