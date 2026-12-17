using System.Threading.Channels;
using Hangfire;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace RadiBoilerplate.BackgroundJobs;

internal sealed partial class BackgroundWorkQueue(
    ILogger<BackgroundWorkQueue> logger,
    IServiceScopeFactory scopes,
    IServiceProvider services) : BackgroundService
{
    private readonly Channel<Func<IServiceProvider, CancellationToken, Task>> _queue =
        Channel.CreateBounded<Func<IServiceProvider, CancellationToken, Task>>(new BoundedChannelOptions(1000) { FullMode = BoundedChannelFullMode.Wait });
    private volatile bool _hangfireReady;

    internal void MarkHangfireReady() => _hangfireReady = true;

    public void Enqueue(Func<IServiceProvider, CancellationToken, Task> work)
    {
        if (!_queue.Writer.TryWrite(work))
        {
            LogQueueFull(logger);
        }

        if (_hangfireReady)
        {
            var hfClient = services.GetService<IBackgroundJobClient>();
            hfClient?.Enqueue<BackgroundWorkQueue>(q => q.DrainPendingAsync(CancellationToken.None));
        }
    }

    public async Task DrainPendingAsync(CancellationToken stoppingToken)
    {
        while (_queue.Reader.TryRead(out var work))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await work(scope.ServiceProvider, stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogFailure(ex);
            }
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var work in _queue.Reader.ReadAllAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await work(scope.ServiceProvider, stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogFailure(ex);
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Background work failed")]
    private partial void LogFailure(Exception exception);

    [LoggerMessage(Level = LogLevel.Error, Message = "The in-memory background queue is full (1000 items); a best-effort task was not queued")]
    private static partial void LogQueueFull(ILogger logger);
}
