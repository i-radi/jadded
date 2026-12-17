using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Logging;

namespace RadiBoilerplate.Persistence.Logging;

public sealed partial class ErrorLogService(
    IServiceScopeFactory scopeFactory,
    IHttpContextAccessor httpContextAccessor,
    TimeProvider timeProvider,
    ILogger<ErrorLogService> logger) : IErrorLogService
{
    internal const string HttpContextDeduplicationKey = "__RadiBoilerplate_ErrorLogged__";

    public Task LogErrorAsync(
        Exception exception,
        string? path = null,
        string? method = null,
        string? queryString = null,
        int? statusCode = null,
        Guid? userId = null,
        string? traceId = null,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(exception);

        return LogAsync(
            message: exception.Message,
            stackTrace: exception.ToString(),
            exceptionType: exception.GetType().FullName ?? exception.GetType().Name,
            source: exception.Source,
            path: path,
            method: method,
            queryString: queryString,
            statusCode: statusCode,
            userId: userId,
            traceId: traceId,
            bypassDeduplication: false,
            cancellationToken: cancellationToken);
    }

    public async Task LogAsync(
        string message,
        string? stackTrace = null,
        string? exceptionType = null,
        string? source = null,
        string? path = null,
        string? method = null,
        string? queryString = null,
        int? statusCode = null,
        Guid? userId = null,
        string? traceId = null,
        bool bypassDeduplication = false,
        CancellationToken cancellationToken = default)
    {
        var httpContext = httpContextAccessor.HttpContext;
        if (!bypassDeduplication && httpContext != null)
        {
            if (httpContext.Items.ContainsKey(HttpContextDeduplicationKey))
            {
                return;
            }

            httpContext.Items[HttpContextDeduplicationKey] = true;
        }

        var record = new ErrorLogRecord
        {
            Id = Guid.NewGuid(),
            Message = message,
            StackTrace = stackTrace,
            ExceptionType = exceptionType,
            Source = source,
            Path = path ?? httpContext?.Request.Path.Value,
            Method = method ?? httpContext?.Request.Method,
            QueryString = queryString ?? httpContext?.Request.QueryString.Value,
            StatusCode = statusCode ?? httpContext?.Response.StatusCode,
            UserId = userId ?? ExtractUserId(httpContext),
            TraceId = traceId ?? httpContext?.TraceIdentifier,
            CreatedAt = timeProvider.GetUtcNow().UtcDateTime
        };

        try
        {
            using var scope = scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();
            db.ErrorLogs.Add(record);
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogPersistenceFailed(logger, ex, record.Message);
        }
    }

    private static Guid? ExtractUserId(HttpContext? httpContext)
    {
        if (httpContext?.User == null)
        {
            return null;
        }

        var sub = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier)
                  ?? httpContext.User.FindFirstValue("sub")
                  ?? httpContext.User.FindFirstValue("userId");

        return Guid.TryParse(sub, out var parsed) ? parsed : null;
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Failed to persist error log to database: {ErrorMessage}")]
    private static partial void LogPersistenceFailed(ILogger logger, Exception ex, string errorMessage);
}
