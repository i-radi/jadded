using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Jadded.Application.Features.Jobs;

namespace Jadded.BackgroundJobs;

/// <summary>Runs the recurring jobs on demand, for hosts that have no in-process scheduler (R10).</summary>
internal sealed partial class ScheduledJobRunner(
    IServiceProvider services,
    ILogger<ScheduledJobRunner> logger) : IScheduledJobRunner
{
    public async Task<IReadOnlyList<ScheduledJobResult>> RunAllAsync(CancellationToken cancellationToken)
    {
        (string Name, Func<CancellationToken, Task<bool>> Run)[] jobs =
        [
            ("listing-expiration", ct => services.GetRequiredService<ListingExpirationJob>().RunOnceAsync(ct)),
            ("subscription-lifecycle", ct => services.GetRequiredService<SubscriptionLifecycleJob>().RunOnceAsync(ct)),
            ("operation-lock-cleanup", ct => services.GetRequiredService<OperationLockCleanupJob>().RunOnceAsync(ct)),
            ("idempotency-cleanup", ct => services.GetRequiredService<IdempotencyCleanupJob>().RunOnceAsync(ct)),
            ("housekeeping-purge", ct => services.GetRequiredService<HousekeepingPurgeJob>().RunOnceAsync(ct)),
            ("video-purge", ct => services.GetRequiredService<VideoPurgeJob>().RunOnceAsync(ct)),
            ("file-purge", ct => services.GetRequiredService<FilePurgeJob>().RunOnceAsync(ct)),
            ("pending-work-digest", ct => services.GetRequiredService<PendingWorkDigestJob>().RunOnceAsync(ct)),
            ("thumbnail-backfill", ct => services.GetRequiredService<ThumbnailBackfillJob>().RunOnceAsync(ct)),
        ];

        var results = new List<ScheduledJobResult>(jobs.Length);
        foreach (var (name, run) in jobs)
        {
            cancellationToken.ThrowIfCancellationRequested();
            try
            {
                // False means another instance holds the job's lock and is running it now.
                if (await run(cancellationToken))
                {
                    results.Add(new ScheduledJobResult(name, true));
                }
            }
            catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
            {
                LogFailed(logger, ex, name);
                results.Add(new ScheduledJobResult(name, false));
            }
        }

        return results;
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Triggered job {Job} failed; continuing with the remaining jobs")]
    private static partial void LogFailed(ILogger logger, Exception exception, string job);
}
