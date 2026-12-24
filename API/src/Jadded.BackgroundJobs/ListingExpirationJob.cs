using Hangfire;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;

namespace Jadded.BackgroundJobs;

[AutomaticRetry(Attempts = 0)]
public sealed class ListingExpirationJob(
    IServiceScopeFactory scopes,
    ILogger<ListingExpirationJob> logger)
{
    public Task<bool> RunOnceAsync(CancellationToken cancellationToken) =>
        DistributedJobRunner.RunRecurringAsync(
            scopes,
            "job:listing-expiration",
            "listing-expiration",
            TimeSpan.FromMinutes(10),
            logger,
            async (services, ct) =>
            {
                var db = services.GetRequiredService<IApplicationDBContext>();
                var notifier = services.GetRequiredService<IListingNotificationDispatcher>();
                var clock = services.GetRequiredService<TimeProvider>();

                await ListingExpirationProcessor.ExpireDueListingsAsync(db, notifier, clock, logger, ct);
                await ListingExpirationProcessor.SendExpiryRemindersAsync(db, notifier, clock, logger, ct);
            },
            cancellationToken);
}
