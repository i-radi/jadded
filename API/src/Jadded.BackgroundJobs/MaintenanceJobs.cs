using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Jadded.Application.Common.Interfaces;

namespace Jadded.BackgroundJobs;

[AutomaticRetry(Attempts = 0)]
public sealed class OperationLockCleanupJob(
    IServiceScopeFactory scopes,
    ILogger<OperationLockCleanupJob> logger)
{
    public Task<bool> RunOnceAsync(CancellationToken cancellationToken) =>
        DistributedJobRunner.RunRecurringAsync(
            scopes,
            "job:operation-lock-cleanup",
            "operation-lock-cleanup",
            TimeSpan.FromMinutes(2),
            logger,
            async (services, ct) =>
            {
                var manager = services.GetRequiredService<IOperationLockManager>();
                await manager.PurgeExpiredLocksAsync(ct);
            },
            cancellationToken);
}

[AutomaticRetry(Attempts = 0)]
public sealed class IdempotencyCleanupJob(
    IServiceScopeFactory scopes,
    ILogger<IdempotencyCleanupJob> logger)
{
    public Task<bool> RunOnceAsync(CancellationToken cancellationToken) =>
        DistributedJobRunner.RunRecurringAsync(
            scopes,
            "job:idempotency-cleanup",
            "idempotency-cleanup",
            TimeSpan.FromMinutes(5),
            logger,
            async (services, ct) =>
            {
                var store = services.GetRequiredService<IIdempotencyStore>();
                await store.PurgeExpiredAsync(ct);
            },
            cancellationToken);
}

[AutomaticRetry(Attempts = 0)]
public sealed class HousekeepingPurgeJob(
    IServiceScopeFactory scopes,
    ILogger<HousekeepingPurgeJob> logger)
{
    public Task<bool> RunOnceAsync(CancellationToken cancellationToken) =>
        DistributedJobRunner.RunRecurringAsync(
            scopes,
            "job:housekeeping-purge",
            "housekeeping-purge",
            TimeSpan.FromMinutes(10),
            logger,
            async (services, ct) =>
            {
                var options = services.GetRequiredService<IOptions<JobsOptions>>().Value;
                var clock = services.GetRequiredService<TimeProvider>();
                var db = services.GetRequiredService<IApplicationDBContext>();
                var persistence = services.GetRequiredService<IPersistenceOperations>();

                await ErrorLogPurger.PurgeOlderThanAsync(db, persistence, clock, options.ErrorLogRetentionDays, ct);

                // The hourly trigger writes several job rows per call, so they share the error-log retention.
                var cutoff = clock.GetUtcNow().UtcDateTime.AddDays(-Math.Max(1, options.ErrorLogRetentionDays));
                await persistence.ExecuteDeleteOrRemoveAsync(db.JobHealthLogs.Where(j => j.RecordedAt < cutoff), ct);
            },
            cancellationToken);
}

public static class ErrorLogPurger
{
    public static Task<int> PurgeOlderThanAsync(
        IApplicationDBContext db,
        IPersistenceOperations persistence,
        TimeProvider clock,
        int retentionDays,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(persistence);
        ArgumentNullException.ThrowIfNull(clock);

        var cutoff = clock.GetUtcNow().UtcDateTime.AddDays(-Math.Max(1, retentionDays));
        var oldLogs = db.ErrorLogs
            .IgnoreQueryFilters()
            .Where(e => e.CreatedAt < cutoff);

        return persistence.ExecuteDeleteOrRemoveAsync(oldLogs, ct);
    }
}
