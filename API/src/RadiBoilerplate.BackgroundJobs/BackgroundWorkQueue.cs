using System.Linq.Expressions;
using System.Threading.Channels;
using Hangfire;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.BackgroundJobs;

internal sealed partial class BackgroundWorkQueue(
    ILogger<BackgroundWorkQueue> logger,
    IServiceScopeFactory scopes,
    IServiceProvider services) : BackgroundService, IBackgroundWorkDispatcher
{
    private readonly Channel<Func<IServiceProvider, CancellationToken, Task>> _queue =
        Channel.CreateBounded<Func<IServiceProvider, CancellationToken, Task>>(new BoundedChannelOptions(1000) { FullMode = BoundedChannelFullMode.Wait });
    private readonly object _idleGate = new();
    private TaskCompletionSource _idle = CompletedTask();
    private int _outstanding;
    private volatile bool _hangfireReady;

    private static TaskCompletionSource CompletedTask()
    {
        var signal = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        signal.SetResult();
        return signal;
    }

    internal Task WhenIdleAsync()
    {
        lock (_idleGate)
        {
            return _idle.Task;
        }
    }

    private void WorkQueued()
    {
        lock (_idleGate)
        {
            if (_outstanding++ == 0)
            {
                _idle = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            }
        }
    }

    private void WorkFinished()
    {
        lock (_idleGate)
        {
            if (--_outstanding == 0)
            {
                _idle.TrySetResult();
            }
        }
    }

    internal void MarkHangfireReady() => _hangfireReady = true;

    public void Enqueue(Func<IServiceProvider, CancellationToken, Task> work)
    {
        WorkQueued();
        if (!_queue.Writer.TryWrite(work))
        {
            WorkFinished();
            LogQueueFull(logger);
        }

        if (_hangfireReady)
        {
            var hfClient = services.GetService<IBackgroundJobClient>();
            hfClient?.Enqueue<BackgroundWorkQueue>(q => q.DrainPendingAsync(CancellationToken.None));
        }
    }

    public void EnqueueDurable<TService>(Expression<Func<TService, Task>> call)
        where TService : notnull
    {
        var hfClient = _hangfireReady ? services.GetService<IBackgroundJobClient>() : null;
        if (hfClient is not null)
        {
            hfClient.Enqueue(call);
            return;
        }

        var compiled = call.Compile();
        Enqueue((provider, _) => compiled(provider.GetRequiredService<TService>()));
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
            finally
            {
                WorkFinished();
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
            finally
            {
                WorkFinished();
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Background work failed")]
    private partial void LogFailure(Exception exception);

    [LoggerMessage(Level = LogLevel.Error, Message = "The in-memory background queue is full (1000 items); a best-effort task was not queued")]
    private static partial void LogQueueFull(ILogger logger);
}
