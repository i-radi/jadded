using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.AdminAlerts;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Files;
using Jadded.Application.Files;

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

                var now = clock.GetUtcNow().UtcDateTime;
                var throttleCutoff = now.AddDays(-1);
                await persistence.ExecuteDeleteOrRemoveAsync(
                    db.AuthThrottles.Where(t => t.LastFailedAt < throttleCutoff && (t.BlockedUntil == null || t.BlockedUntil < now)),
                    ct);

                await ExpiredCredentialPurger.PurgeAsync(db, persistence, clock, ct);
                await ViewMarkPurger.PurgeAsync(db, persistence, clock, ct);
            },
            cancellationToken);
}

/// <summary>View marks live 24 hours; salts long enough to cover the day before.</summary>
public static class ViewMarkPurger
{
    public static async Task PurgeAsync(
        IApplicationDBContext db,
        IPersistenceOperations persistence,
        TimeProvider clock,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(persistence);
        ArgumentNullException.ThrowIfNull(clock);

        var now = clock.GetUtcNow().UtcDateTime;
        var markCutoff = now.AddHours(-24);
        await persistence.ExecuteDeleteOrRemoveAsync(db.ListingViewMarks.Where(m => m.ViewedAt < markCutoff), ct);

        var saltCutoff = DateOnly.FromDateTime(now).AddDays(-2);
        await persistence.ExecuteDeleteOrRemoveAsync(db.ViewSalts.Where(s => s.Day < saltCutoff), ct);
    }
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

/// <summary>The privacy policy promises that expired sessions and codes are gone after 30 days.</summary>
public static class ExpiredCredentialPurger
{
    public const int RetentionDays = 30;

    public static async Task PurgeAsync(
        IApplicationDBContext db,
        IPersistenceOperations persistence,
        TimeProvider clock,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(persistence);
        ArgumentNullException.ThrowIfNull(clock);

        var cutoff = clock.GetUtcNow().UtcDateTime.AddDays(-RetentionDays);
        await persistence.ExecuteDeleteOrRemoveAsync(
            db.RefreshTokens.IgnoreQueryFilters().Where(t => t.ExpiresAt < cutoff), ct);
        await persistence.ExecuteDeleteOrRemoveAsync(
            db.OtpCodes.IgnoreQueryFilters().Where(o => o.ExpiresAt < cutoff), ct);
    }
}

/// <summary>Mails admins about overdue moderation, reports and payment proofs (STORY-057).</summary>
[AutomaticRetry(Attempts = 0)]
public sealed class PendingWorkDigestJob(
    IServiceScopeFactory scopes,
    ILogger<PendingWorkDigestJob> logger)
{
    public Task<bool> RunOnceAsync(CancellationToken cancellationToken) =>
        DistributedJobRunner.RunRecurringAsync(
            scopes,
            "job:pending-work-digest",
            "pending-work-digest",
            TimeSpan.FromMinutes(10),
            logger,
            async (services, ct) => await services.GetRequiredService<PendingWorkDigestProcessor>().RunAsync(ct),
            cancellationToken);
}

/// <summary>Makes thumbnails for older listing photos, a batch at a time (STORY-059).</summary>
[AutomaticRetry(Attempts = 0)]
public sealed class ThumbnailBackfillJob(
    IServiceScopeFactory scopes,
    ILogger<ThumbnailBackfillJob> logger)
{
    public Task<bool> RunOnceAsync(CancellationToken cancellationToken) =>
        DistributedJobRunner.RunRecurringAsync(
            scopes,
            "job:thumbnail-backfill",
            "thumbnail-backfill",
            TimeSpan.FromMinutes(30),
            logger,
            async (services, ct) => await services.GetRequiredService<ThumbnailBackfillProcessor>().RunAsync(ct),
            cancellationToken);
}

/// <summary>Moves private files out of the public bucket, then deletes the files queued for deletion.</summary>
[AutomaticRetry(Attempts = 0)]
public sealed class VideoPurgeJob(
    IServiceScopeFactory scopes,
    ILogger<VideoPurgeJob> logger)
{
    public Task<bool> RunOnceAsync(CancellationToken cancellationToken) =>
        DistributedJobRunner.RunRecurringAsync(
            scopes,
            "job:video-purge",
            "video-purge",
            TimeSpan.FromMinutes(10),
            logger,
            (services, ct) => services.GetRequiredService<VideoPurgeProcessor>().RunAsync(ct),
            cancellationToken);
}

public sealed partial class FilePurgeJob(
    IServiceScopeFactory scopes,
    ILogger<FilePurgeJob> logger)
{
    public Task<bool> RunOnceAsync(CancellationToken cancellationToken) =>
        DistributedJobRunner.RunRecurringAsync(
            scopes,
            "job:file-purge",
            "file-purge",
            TimeSpan.FromMinutes(10),
            logger,
            async (services, ct) =>
            {
                var move = await services.GetRequiredService<IPrivateFileMover>().MoveToPrivateAsync(ct);
                var purge = await services.GetRequiredService<FilePurgeProcessor>().RunAsync(ct);
                if (purge.Failed > 0)
                {
                    LogPurgeFailures(logger, purge.Failed);
                }

                // Private files left in the public bucket must show up in the job health.
                if (move.Failed > 0)
                {
                    throw new InvalidOperationException($"{move.Failed} private file(s) could not be moved out of the public bucket.");
                }
            },
            cancellationToken);

    [LoggerMessage(Level = LogLevel.Warning, Message = "{Count} queued file deletion(s) failed and will be retried")]
    private static partial void LogPurgeFailures(ILogger logger, int count);
}
