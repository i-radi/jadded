using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Jadded.Application.Common.Interfaces;

namespace Jadded.BackgroundJobs;

internal sealed partial class ErrorLogRetentionHostedService(
    IServiceScopeFactory scopes,
    IOptions<JobsOptions> jobsOptions,
    TimeProvider clock,
    ILogger<ErrorLogRetentionHostedService> logger) : BackgroundService
{
    private static readonly TimeSpan StartupDelay = TimeSpan.FromSeconds(15);
    private static readonly TimeSpan SweepInterval = TimeSpan.FromHours(24);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(StartupDelay, stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return;
        }

        await RunPurgeOnceAsync(stoppingToken);

        using var timer = new PeriodicTimer(SweepInterval);
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if (!await timer.WaitForNextTickAsync(stoppingToken))
                {
                    break;
                }
            }
            catch (OperationCanceledException)
            {
                break;
            }

            await RunPurgeOnceAsync(stoppingToken);
        }
    }

    private async Task RunPurgeOnceAsync(CancellationToken ct)
    {
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            var persistence = scope.ServiceProvider.GetRequiredService<IPersistenceOperations>();
            if (!persistence.IsRelational)
            {
                return;
            }

            var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();
            var retentionDays = jobsOptions.Value.ErrorLogRetentionDays;
            var deleted = await ErrorLogPurger.PurgeOlderThanAsync(db, persistence, clock, retentionDays, ct);
            if (deleted > 0)
            {
                LogPurgedErrorLogs(logger, deleted, retentionDays);
            }
        }
        catch (OperationCanceledException)
        {
            // Host is shutting down.
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            LogPurgeFailed(logger, ex);
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Purged {DeletedCount} error_logs older than {RetentionDays} days.")]
    private static partial void LogPurgedErrorLogs(ILogger logger, int deletedCount, int retentionDays);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Error log retention sweep failed and will retry on the next interval.")]
    private static partial void LogPurgeFailed(ILogger logger, Exception ex);
}
