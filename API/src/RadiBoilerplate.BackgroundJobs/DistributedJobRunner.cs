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
        string healthSource,
        TimeSpan leaseDuration,
        ILogger logger,
        Func<IServiceProvider, CancellationToken, Task> work,
        CancellationToken cancellationToken)
    {
        bool ran;
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            ran = await RunExclusiveAsync(scope.ServiceProvider, jobKey, leaseDuration, logger, ct => work(scope.ServiceProvider, ct), cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogJobFailed(logger, ex, jobKey);
            await RecordHealthAsync(scopes, healthSource, false, ex.GetType().Name);
            throw;
        }

        if (ran)
        {
            await RecordHealthAsync(scopes, healthSource, true, null);
        }
    }

    public static void ThrowIfAnyFailed(string jobKey, IReadOnlyList<Exception> failures, int total)
    {
        if (failures.Count > 0)
        {
            throw new AggregateException($"{jobKey}: {failures.Count} of {total} item(s) failed", failures);
        }
    }

    private static async Task RecordHealthAsync(IServiceScopeFactory scopes, string source, bool ok, string? detail)
    {
        await using var scope = scopes.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<IHealthRecorder>().RecordAsync(source, ok, detail, CancellationToken.None);
    }

    [LoggerMessage(Level = LogLevel.Debug, Message = "Skipping recurring job cycle {JobKey} because another container holds the distributed lock")]
    private static partial void LogJobSkipped(ILogger logger, string jobKey);

    [LoggerMessage(Level = LogLevel.Error, Message = "Recurring job {JobKey} failed")]
    private static partial void LogJobFailed(ILogger logger, Exception exception, string jobKey);
}
