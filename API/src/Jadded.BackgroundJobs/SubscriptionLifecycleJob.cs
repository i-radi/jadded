using Hangfire;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;

namespace Jadded.BackgroundJobs;

[AutomaticRetry(Attempts = 0)]
public sealed class SubscriptionLifecycleJob(
    IServiceScopeFactory scopes,
    ILogger<SubscriptionLifecycleJob> logger)
{
    public Task<bool> RunOnceAsync(CancellationToken cancellationToken) =>
        DistributedJobRunner.RunRecurringAsync(
            scopes,
            "job:subscription-lifecycle",
            "subscription-lifecycle",
            TimeSpan.FromMinutes(10),
            logger,
            async (services, ct) =>
            {
                var db = services.GetRequiredService<IApplicationDBContext>();
                var notifier = services.GetRequiredService<ISubscriptionNotificationDispatcher>();
                var clock = services.GetRequiredService<TimeProvider>();

                await SubscriptionLifecycleProcessor.RunAsync(db, notifier, clock, ct);
            },
            cancellationToken);
}
