using Hangfire;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace Jadded.BackgroundJobs;

internal sealed class HangfireJobScheduler(
    IServiceProvider services,
    IOptions<JobsOptions> jobsOptions) : IHostedService
{
    public Task StartAsync(CancellationToken cancellationToken)
    {
        var options = jobsOptions.Value;
        if (!options.Enabled)
        {
            return Task.CompletedTask;
        }

        var manager = services.GetService<IRecurringJobManager>();
        if (manager is null)
        {
            return Task.CompletedTask;
        }

        services.GetService<BackgroundWorkQueue>()?.MarkHangfireReady();
        Register(manager, options);
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;

    internal static void Register(IRecurringJobManager manager, JobsOptions options)
    {
        manager.AddOrUpdate<OperationLockCleanupJob>("jadded-operation-lock-cleanup", job => job.RunOnceAsync(CancellationToken.None), options.OperationLockCleanupCron);
        manager.AddOrUpdate<IdempotencyCleanupJob>("jadded-idempotency-cleanup", job => job.RunOnceAsync(CancellationToken.None), options.IdempotencyCleanupCron);
        manager.AddOrUpdate<HousekeepingPurgeJob>("jadded-housekeeping-purge", job => job.RunOnceAsync(CancellationToken.None), options.HousekeepingPurgeCron);
        manager.AddOrUpdate<PendingWorkDigestJob>("jadded-pending-work-digest", job => job.RunOnceAsync(CancellationToken.None), options.PendingWorkDigestCron);
        manager.AddOrUpdate<ThumbnailBackfillJob>("jadded-thumbnail-backfill", job => job.RunOnceAsync(CancellationToken.None), options.ThumbnailBackfillCron);
        manager.AddOrUpdate<VideoPurgeJob>("jadded-video-purge", job => job.RunOnceAsync(CancellationToken.None), options.VideoPurgeCron);
        manager.AddOrUpdate<FilePurgeJob>("jadded-file-purge", job => job.RunOnceAsync(CancellationToken.None), options.FilePurgeCron);
        manager.AddOrUpdate<ListingExpirationJob>("jadded-listing-expiration", job => job.RunOnceAsync(CancellationToken.None), options.ListingExpirationCron);
        manager.AddOrUpdate<SubscriptionLifecycleJob>("jadded-subscription-lifecycle", job => job.RunOnceAsync(CancellationToken.None), options.SubscriptionLifecycleCron);
    }
}
