using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Security;

namespace Jadded.Persistence.Security;

/// <summary>
/// Counters in <c>public.auth_throttles</c>. It works in its own scope, so a counted attempt survives the
/// request's rollback, and reserves with one atomic upsert, so parallel guesses cannot all pass.
/// </summary>
public sealed class AuthThrottleStore(IServiceScopeFactory scopeFactory, TimeProvider clock) : IAuthThrottle
{
    public const int PairThreshold = 5;
    public const int SubjectThreshold = 20;
    public static readonly TimeSpan Window = TimeSpan.FromMinutes(15);
    private const int FirstBlockSeconds = 60;
    private const int MaxBlockSeconds = 900;
    private const int HalfKeyLength = 32;
    private static readonly string SharedSuffix = new('0', HalfKeyLength);
    private static readonly Lock InMemoryGate = new();

    public async Task<TimeSpan?> ReserveAsync(string scope, string subject, string? clientIp, CancellationToken cancellationToken = default)
    {
        var counters = Counters(scope, subject, clientIp);
        var keys = counters.Select(c => c.Key).ToList();
        var now = clock.GetUtcNow().UtcDateTime;

        await using var services = scopeFactory.CreateAsyncScope();
        var db = services.ServiceProvider.GetRequiredService<IApplicationDBContext>();

        // A refused attempt is counted nowhere, so every counter is checked before any is touched.
        if (await RemainingBlockAsync(db, keys, now, cancellationToken) is { } blocked)
        {
            return blocked;
        }

        foreach (var (key, threshold) in counters)
        {
            var reserved = db is DbContext context && context.Database.IsRelational()
                ? await ReserveRelationalAsync(context, key, scope, threshold, now, cancellationToken)
                : ReserveInMemory(db, key, scope, threshold, now);
            if (!reserved)
            {
                return await RemainingBlockAsync(db, [key], now, cancellationToken) ?? TimeSpan.FromSeconds(1);
            }
        }

        return null;
    }

    public async Task ResetAsync(string scope, string subject, string? clientIp, CancellationToken cancellationToken = default)
    {
        await using var services = scopeFactory.CreateAsyncScope();
        var db = services.ServiceProvider.GetRequiredService<IApplicationDBContext>();

        IQueryable<AuthThrottle> query;
        if (clientIp is null)
        {
            var prefix = Half($"{scope}:{subject}");
            query = db.AuthThrottles.Where(x => x.KeyHash.StartsWith(prefix));
        }
        else
        {
            var keys = Counters(scope, subject, clientIp).Select(c => c.Key).ToList();
            query = db.AuthThrottles.Where(x => keys.Contains(x.KeyHash));
        }

        if (db is DbContext context && context.Database.IsRelational())
        {
            await query.ExecuteDeleteAsync(cancellationToken);
            return;
        }

        db.AuthThrottles.RemoveRange(await query.ToListAsync(cancellationToken));
        await db.SaveChangesAsync(cancellationToken);
    }

    private static (string Key, int Threshold)[] Counters(string scope, string subject, string? clientIp)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(scope);
        ArgumentException.ThrowIfNullOrWhiteSpace(subject);

        // First half: scope and subject (so a reset can clear every address). Second half: the address.
        var prefix = Half($"{scope}:{subject}");
        return clientIp is null
            ? [(prefix + SharedSuffix, PairThreshold)]
            : [(prefix + Half(clientIp), PairThreshold), (prefix + SharedSuffix, SubjectThreshold)];
    }

    private static string Half(string value) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(value)))[..HalfKeyLength];

    private static async Task<TimeSpan?> RemainingBlockAsync(
        IApplicationDBContext db,
        List<string> keys,
        DateTime now,
        CancellationToken cancellationToken)
    {
        var until = await db.AuthThrottles
            .AsNoTracking()
            .Where(x => keys.Contains(x.KeyHash) && x.BlockedUntil > now)
            .OrderByDescending(x => x.BlockedUntil)
            .Select(x => x.BlockedUntil)
            .FirstOrDefaultAsync(cancellationToken);
        return until is null ? null : until.Value - now;
    }

    private static async Task<bool> ReserveRelationalAsync(
        DbContext context,
        string key,
        string scope,
        int threshold,
        DateTime now,
        CancellationToken cancellationToken)
    {
        var cutoff = now - Window;

        // No row is changed while the key is blocked, which tells the caller it was refused.
        var rows = await context.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO public.auth_throttles AS t (key_hash, scope, failed_count, last_failed_at, blocked_until)
            VALUES ({key}, {scope}, 1, {now}, NULL)
            ON CONFLICT (key_hash) DO UPDATE
            SET failed_count = CASE WHEN t.last_failed_at <= {cutoff} THEN 1 ELSE t.failed_count + 1 END,
                last_failed_at = {now},
                blocked_until = CASE
                    WHEN t.last_failed_at > {cutoff} AND t.failed_count + 1 >= {threshold}
                    THEN {now} + make_interval(secs => LEAST({MaxBlockSeconds}, {FirstBlockSeconds} * power(2, LEAST(t.failed_count + 1 - {threshold}, 4))))
                    ELSE NULL
                END
            WHERE t.blocked_until IS NULL OR t.blocked_until <= {now}
            """, cancellationToken);
        return rows == 1;
    }

    private static bool ReserveInMemory(IApplicationDBContext db, string key, string scope, int threshold, DateTime now)
    {
        lock (InMemoryGate)
        {
            var row = db.AuthThrottles.FirstOrDefault(x => x.KeyHash == key);
            if (row is null)
            {
                row = new AuthThrottle { KeyHash = key, Scope = scope };
                db.AuthThrottles.Add(row);
            }
            else
            {
                if (row.BlockedUntil > now)
                {
                    return false;
                }

                if (now - row.LastFailedAt >= Window)
                {
                    row.FailedCount = 0;
                }
            }

            row.FailedCount++;
            row.LastFailedAt = now;
            row.BlockedUntil = row.FailedCount >= threshold
                ? now.AddSeconds(Math.Min(MaxBlockSeconds, FirstBlockSeconds * (1 << Math.Min(row.FailedCount - threshold, 4))))
                : null;
            db.SaveChangesAsync().GetAwaiter().GetResult();
            return true;
        }
    }
}
