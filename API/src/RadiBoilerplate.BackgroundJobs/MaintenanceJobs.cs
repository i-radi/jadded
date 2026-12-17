using Hangfire;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.BackgroundJobs;

[AutomaticRetry(Attempts = 0)]
public sealed class OperationLockCleanupJob(
    IServiceScopeFactory scopes,
    ILogger<OperationLockCleanupJob> logger)
{
    public Task RunOnceAsync(CancellationToken cancellationToken) =>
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
    public Task RunOnceAsync(CancellationToken cancellationToken) =>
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
    public Task RunOnceAsync(CancellationToken cancellationToken) =>
        DistributedJobRunner.RunRecurringAsync(
            scopes,
            "job:housekeeping-purge",
            "housekeeping-purge",
            TimeSpan.FromMinutes(10),
            logger,
            async (services, ct) =>
            {
                var options = services.GetRequiredService<Microsoft.Extensions.Options.IOptions<JobsOptions>>().Value;
                var clock = services.GetRequiredService<TimeProvider>();
                var db = services.GetRequiredService<IApplicationDBContext>();
                var persistence = services.GetRequiredService<IPersistenceOperations>();
                var cutoff = clock.GetUtcNow().UtcDateTime.AddDays(-Math.Max(1, options.ErrorLogRetentionDays));

                var oldLogs = db.ErrorLogs.Where(e => e.CreatedAt < cutoff);
                await persistence.ExecuteDeleteOrRemoveAsync(oldLogs, ct);
            },
            cancellationToken);
}
