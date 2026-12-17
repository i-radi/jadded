using System.Collections.Concurrent;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.Persistence.Logging;

public sealed class DatabaseLoggerProvider(IServiceProvider serviceProvider) : ILoggerProvider
{
    private readonly ConcurrentDictionary<string, DatabaseLogger> _loggers = new(StringComparer.Ordinal);

    public ILogger CreateLogger(string categoryName) =>
        _loggers.GetOrAdd(categoryName, name => new DatabaseLogger(name, serviceProvider));

    public void Dispose()
    {
        _loggers.Clear();
    }
}

internal sealed class DatabaseLogger(string categoryName, IServiceProvider serviceProvider) : ILogger
{
    private static readonly AsyncLocal<bool> _isWriting = new();

    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

    public bool IsEnabled(LogLevel logLevel) => logLevel >= LogLevel.Error;

    public void Log<TState>(
        LogLevel logLevel,
        EventId eventId,
        TState state,
        Exception? exception,
        Func<TState, Exception?, string> formatter)
    {
        if (!IsEnabled(logLevel))
        {
            return;
        }

        if (categoryName.StartsWith("Microsoft.EntityFrameworkCore", StringComparison.OrdinalIgnoreCase) ||
            categoryName.StartsWith("Npgsql", StringComparison.OrdinalIgnoreCase) ||
            categoryName.StartsWith("RadiBoilerplate.Persistence.Logging", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        if (_isWriting.Value)
        {
            return;
        }

        _isWriting.Value = true;
        try
        {
            var httpContext = serviceProvider.GetService<IHttpContextAccessor>()?.HttpContext;

            if (httpContext?.Items.ContainsKey(ErrorLogService.HttpContextDeduplicationKey) == true)
            {
                return;
            }

            if (httpContext != null)
            {
                httpContext.Items[ErrorLogService.HttpContextDeduplicationKey] = true;
            }

            var message = formatter(state, exception);
            var stackTrace = exception?.ToString() ?? Environment.StackTrace;
            var exceptionType = exception?.GetType().FullName ?? "LogError";
            var source = exception?.Source ?? categoryName;

            var errorLogService = serviceProvider.GetService<IErrorLogService>();
            if (errorLogService == null)
            {
                return;
            }

            var path = httpContext?.Request.Path.Value;
            var method = httpContext?.Request.Method;
            var query = httpContext?.Request.QueryString.HasValue == true
                ? HttpPayloadRedactor.RedactUrl(httpContext.Request.QueryString.Value)
                : null;
            int? status = httpContext?.Response.StatusCode is >= 400 and var code ? code : null;
            var userId = Guid.TryParse(httpContext?.User.FindFirst("sub")?.Value, out var uid) ? uid : (Guid?)null;
            var traceId = httpContext?.TraceIdentifier;

            _ = Task.Run(async () =>
            {
                try
                {
                    await errorLogService.LogAsync(
                        message: message,
                        stackTrace: stackTrace,
                        exceptionType: exceptionType,
                        source: source,
                        path: path,
                        method: method,
                        queryString: query,
                        statusCode: status,
                        userId: userId,
                        traceId: traceId,
                        bypassDeduplication: true,
                        cancellationToken: CancellationToken.None);
                }
                catch (Exception writeFailure)
                {
                    await Console.Error.WriteLineAsync("error_logs write failed: " + writeFailure.Message);
                }
            });
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            Console.Error.WriteLine("DatabaseLogger skipped error write: " + ex.Message);
        }
        finally
        {
            _isWriting.Value = false;
        }
    }
}
