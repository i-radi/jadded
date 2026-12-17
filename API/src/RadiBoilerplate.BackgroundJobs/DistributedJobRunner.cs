using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.BackgroundJobs;

internal static partial class DistributedJobRunner
{
    public static async Task<bool> RunExclusiveAsync(
        IServiceProvider scopeServices,
        string jobKey,
        TimeSpan leaseDuration,
        ILogger logger,
        Func<CancellationToken, Task> work,
        CancellationToken cancellationToken)
    {
        var lockManager = scopeServices.GetRequiredService<IOperationLockManager>();
        var handle = await lockManager.TryAcquireAsync(jobKey, leaseDuration, cancellationToken);
        if (!handle.Acquired)
        {
            LogJobSkipped(logger, jobKey);
            return false;
        }

        try
        {
            using var actor = SystemActorScope.Begin(jobKey);
            await work(cancellationToken);
            return true;
        }
        finally
        {
            await lockManager.ReleaseAsync(handle, CancellationToken.None);
        }
    }

    public static async Task RunRecurringAsync(
        IServiceScopeFactory scopes,
        string jobKey,
        TimeSpan leaseDuration,
        ILogger logger,
        Func<IServiceProvider, CancellationToken, Task> work,
        CancellationToken cancellationToken)
    {
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            await RunExclusiveAsync(scope.ServiceProvider, jobKey, leaseDuration, logger, ct => work(scope.ServiceProvider, ct), cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogJobFailed(logger, ex, jobKey);
            throw;
        }
    }

    [LoggerMessage(Level = LogLevel.Debug, Message = "Skipping recurring job cycle {JobKey} because another container holds the distributed lock")]
    private static partial void LogJobSkipped(ILogger logger, string jobKey);

    [LoggerMessage(Level = LogLevel.Error, Message = "Recurring job {JobKey} failed")]
    private static partial void LogJobFailed(ILogger logger, Exception exception, string jobKey);
}
