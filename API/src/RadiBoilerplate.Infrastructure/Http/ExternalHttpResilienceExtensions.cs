using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Http.Resilience;
using Microsoft.Extensions.Logging;
using Polly;

namespace RadiBoilerplate.Infrastructure.Http;

public static partial class ExternalHttpResilienceExtensions
{
    public static readonly TimeSpan DefaultAttemptTimeout = TimeSpan.FromSeconds(15);

    public static IHttpClientBuilder AddExternalHttpDefaults(
        this IHttpClientBuilder builder,
        bool enableRetries = true,
        bool logBodies = true) =>
        builder.AddExternalHttpDefaults(enableRetries, logBodies, DefaultAttemptTimeout);

    public static IHttpClientBuilder AddExternalHttpDefaults(
        this IHttpClientBuilder builder,
        bool enableRetries,
        bool logBodies,
        TimeSpan attemptTimeout)
    {
        builder.AddHttpMessageHandler(sp => new ExternalHttpLoggingHandler(
            sp.GetRequiredService<ILogger<ExternalHttpLoggingHandler>>(),
            logBodies));
        var clientName = builder.Name;
        builder.AddStandardResilienceHandler().Configure((options, services) =>
        {
            var logger = services.GetRequiredService<ILoggerFactory>()
                .CreateLogger("RadiBoilerplate.Infrastructure.Http.ExternalHttpResilience");
            options.Retry.OnRetry = args =>
            {
                LogRetry(logger, clientName, args.AttemptNumber + 1, (int?)args.Outcome.Result?.StatusCode, args.RetryDelay, args.Outcome.Exception);
                return default;
            };
            options.CircuitBreaker.OnOpened = args =>
            {
                LogCircuitOpened(logger, clientName, args.BreakDuration, (int?)args.Outcome.Result?.StatusCode, args.Outcome.Exception);
                return default;
            };
            options.CircuitBreaker.OnClosed = _ =>
            {
                LogCircuitClosed(logger, clientName);
                return default;
            };

            options.AttemptTimeout.Timeout = attemptTimeout;
            var total = attemptTimeout * 3;
            options.TotalRequestTimeout.Timeout = total > TimeSpan.FromSeconds(45) ? total : TimeSpan.FromSeconds(45);
            var sampling = attemptTimeout * 2;
            options.CircuitBreaker.SamplingDuration = sampling > TimeSpan.FromSeconds(30) ? sampling : TimeSpan.FromSeconds(30);
            options.CircuitBreaker.FailureRatio = 0.5;
            options.CircuitBreaker.MinimumThroughput = 10;
            options.CircuitBreaker.BreakDuration = TimeSpan.FromSeconds(15);

            if (enableRetries)
            {
                options.Retry.MaxRetryAttempts = 3;
                options.Retry.Delay = TimeSpan.FromMilliseconds(500);
                options.Retry.BackoffType = DelayBackoffType.Exponential;
                options.Retry.UseJitter = true;
                options.Retry.DisableForUnsafeHttpMethods();
            }
            else
            {
                options.Retry.MaxRetryAttempts = 1;
                options.Retry.ShouldHandle = _ => ValueTask.FromResult(false);
            }
        });

        return builder;
    }

    [LoggerMessage(EventId = 720, Level = LogLevel.Warning, Message = "External HTTP {Client}: retry {Attempt} after status {StatusCode}, waiting {Delay}")]
    private static partial void LogRetry(ILogger logger, string client, int attempt, int? statusCode, TimeSpan delay, Exception? exception);

    [LoggerMessage(EventId = 721, Level = LogLevel.Error, Message = "External HTTP {Client}: circuit opened for {BreakDuration} after status {StatusCode}")]
    private static partial void LogCircuitOpened(ILogger logger, string client, TimeSpan breakDuration, int? statusCode, Exception? exception);

    [LoggerMessage(EventId = 722, Level = LogLevel.Information, Message = "External HTTP {Client}: circuit closed")]
    private static partial void LogCircuitClosed(ILogger logger, string client);
}
