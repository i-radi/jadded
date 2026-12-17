using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Persistence.Context;

namespace Jadded.Api.Http;

internal static class JsonSetup
{
    public static void Configure(JsonSerializerOptions options)
    {
        options.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
        options.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseUpper));
    }
}

internal sealed class HttpContextRequestHeaderAccessor(IHttpContextAccessor httpContextAccessor) : IRequestHeaderAccessor
{
    public string? GetHeader(string name)
    {
        var values = httpContextAccessor.HttpContext?.Request.Headers[name];
        return values.HasValue && values.Value.Count > 0 ? values.Value[0] : null;
    }

    public void SetResponseHeader(string name, string value)
    {
        if (httpContextAccessor.HttpContext is { } ctx && !ctx.Response.HasStarted)
        {
            ctx.Response.Headers[name] = value;
        }
    }
}

[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class DisableProductionAttribute : Attribute, IAsyncResourceFilter
{
    public Task OnResourceExecutionAsync(ResourceExecutingContext context, ResourceExecutionDelegate next)
    {
        var deployment = context.HttpContext.RequestServices.GetService<IOptions<DeploymentOptions>>()?.Value;
        if (deployment is { IsProduction: true })
        {
            context.Result = new NotFoundObjectResult(ApiErrorResponse.Create(
                ApiErrorCodes.NotFound,
                "Not found",
                requestId: context.HttpContext.TraceIdentifier));
            return Task.CompletedTask;
        }

        return next();
    }
}

internal sealed class DatabaseHealthCheck(ApplicationDBContext db) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        try
        {
            var canConnect = await db.Database.CanConnectAsync(cancellationToken);
            return canConnect ? HealthCheckResult.Healthy() : HealthCheckResult.Unhealthy("Database unreachable.");
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            return HealthCheckResult.Unhealthy("Database check failed.", ex);
        }
    }
}

internal static class InvalidRequestResponse
{
    public static IActionResult Create(ActionContext context)
    {
        var details = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var (key, entry) in context.ModelState)
        {
            if (entry.Errors.Count > 0)
            {
                var field = string.IsNullOrEmpty(key) ? "request" : char.ToLowerInvariant(key[0]) + key[1..];
                details[field] = entry.Errors[0].ErrorMessage;
            }
        }

        return new BadRequestObjectResult(ApiErrorResponse.Create(
            ApiErrorCodes.ValidationError,
            "Request validation failed",
            details,
            requestId: context.HttpContext.TraceIdentifier));
    }
}

internal sealed class RequestContextLoggingMiddleware(RequestDelegate next, ILogger<RequestContextLoggingMiddleware> logger)
{
    public const string RequestIdHeader = "X-Request-Id";
    public const string CorrelationIdHeader = "X-Correlation-Id";

    public async Task InvokeAsync(HttpContext context)
    {
        var requestId = ResolveRequestId(context);
        context.TraceIdentifier = requestId;

        context.Response.OnStarting(() =>
        {
            context.Response.Headers[RequestIdHeader] = requestId;
            context.Response.Headers[CorrelationIdHeader] = requestId;
            return Task.CompletedTask;
        });

        context.Response.Headers[RequestIdHeader] = requestId;
        context.Response.Headers[CorrelationIdHeader] = requestId;

        var idempotencyKey = context.Request.Headers[IIdempotentRequest.IdempotencyKeyHeader].FirstOrDefault();
        using var scope = logger.BeginScope(new Dictionary<string, object?>
        {
            ["RequestId"] = requestId,
            ["TraceId"] = requestId,
            ["IdempotencyKey"] = idempotencyKey
        });
        await next(context);
    }

    private static string ResolveRequestId(HttpContext context)
    {
        var incoming = context.Request.Headers[RequestIdHeader].FirstOrDefault()
                       ?? context.Request.Headers[CorrelationIdHeader].FirstOrDefault();

        return Guid.TryParse(incoming, out var parsed)
            ? parsed.ToString("D")
            : Guid.NewGuid().ToString("D");
    }
}

internal sealed class UserLoggingScopeMiddleware(RequestDelegate next, ILogger<UserLoggingScopeMiddleware> logger)
{
    public async Task InvokeAsync(HttpContext context, ICurrentUser currentUser)
    {
        using var scope = logger.BeginScope(new Dictionary<string, object?>
        {
            ["UserId"] = currentUser.UserId
        });
        await next(context);
    }
}

internal sealed partial class InboundWebhookLoggingMiddleware(
    RequestDelegate next,
    ILogger<InboundWebhookLoggingMiddleware> logger)
{
    public static bool IsThirdPartyInboundPath(PathString path)
    {
        var value = path.Value ?? string.Empty;
        return value.StartsWith("/api/webhooks/", StringComparison.OrdinalIgnoreCase)
               || value.Contains("/webhook", StringComparison.OrdinalIgnoreCase)
               || value.Contains("/callback", StringComparison.OrdinalIgnoreCase);
    }

    public async Task InvokeAsync(HttpContext context)
    {
        if (!IsThirdPartyInboundPath(context.Request.Path))
        {
            await next(context);
            return;
        }

        context.Request.EnableBuffering();
        using var reader = new StreamReader(context.Request.Body, leaveOpen: true);
        var rawBody = await reader.ReadToEndAsync(context.RequestAborted);
        context.Request.Body.Position = 0;

        await next(context);

        var redacted = HttpPayloadRedactor.RedactBody(rawBody);
        LogInboundWebhook(logger, context.Request.Method, context.Request.Path.Value ?? string.Empty, context.Response.StatusCode, redacted);
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Inbound webhook {Method} {Path} -> {StatusCode} Body={Body}")]
    private static partial void LogInboundWebhook(ILogger logger, string method, string path, int statusCode, string body);
}
