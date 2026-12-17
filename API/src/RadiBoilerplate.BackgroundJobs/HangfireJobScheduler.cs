using Hangfire;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace RadiBoilerplate.BackgroundJobs;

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
        manager.AddOrUpdate<OperationLockCleanupJob>("radiboilerplate-operation-lock-cleanup", job => job.RunOnceAsync(CancellationToken.None), options.OperationLockCleanupCron);
        manager.AddOrUpdate<IdempotencyCleanupJob>("radiboilerplate-idempotency-cleanup", job => job.RunOnceAsync(CancellationToken.None), options.IdempotencyCleanupCron);
        manager.AddOrUpdate<HousekeepingPurgeJob>("radiboilerplate-housekeeping-purge", job => job.RunOnceAsync(CancellationToken.None), options.HousekeepingPurgeCron);
    }
}
