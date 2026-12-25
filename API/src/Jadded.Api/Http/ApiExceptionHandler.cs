using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Api.Http;

internal sealed partial class ApiExceptionHandler(
    ILogger<ApiExceptionHandler> logger,
    IErrorLogService errorLogService) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        var requestId = context.TraceIdentifier;
        var (status, body) = Map(exception, requestId);
        context.Response.StatusCode = status;

        if (status >= StatusCodes.Status500InternalServerError)
        {
            LogUnexpectedError(exception, context.Request.Method, context.Request.Path);
            await errorLogService.LogErrorAsync(
                exception: exception,
                path: context.Request.Path.Value,
                method: context.Request.Method,
                queryString: context.Request.QueryString.HasValue
                    ? HttpPayloadRedactor.RedactUrl(context.Request.QueryString.Value)
                    : null,
                statusCode: status,
                traceId: requestId,
                cancellationToken: cancellationToken);
        }
        else
        {
            LogExpectedError(body.Error.Code, context.Request.Method, context.Request.Path);
        }

        await context.Response.WriteAsJsonAsync(body, cancellationToken);
        return true;
    }

    /// <summary>True for an exception the API answers with a 4xx; these are not reported as errors.</summary>
    internal static bool IsExpected(Exception exception) =>
        Map(exception, string.Empty).Status < StatusCodes.Status500InternalServerError;

    private static (int Status, ApiErrorResponse Body) Map(Exception exception, string requestId) => exception switch
    {
        ValidationException e => (400, ApiErrorResponse.Create(ApiErrorCodes.ValidationError, "Request validation failed", e.Details, e.FieldCodes, requestId)),
        UnauthorizedException e => (401, ApiErrorResponse.Create(ApiErrorCodes.Unauthorized, e.Message, requestId: requestId)),
        NotFoundException e => (404, ApiErrorResponse.Create(e.Code, "Resource not found", requestId: requestId)),
        ForbiddenException => (403, ApiErrorResponse.Create(ApiErrorCodes.Forbidden, "You do not have permission to perform this action", requestId: requestId)),
        ConflictException e => (409, ApiErrorResponse.Create(ApiErrorCodes.Conflict, e.Message, requestId: requestId)),
        DbUpdateConcurrencyException => (409, ApiErrorResponse.Create(ApiErrorCodes.ConcurrencyConflict, "The record was modified by another request. Please refresh and try again.", requestId: requestId)),
        BusinessRuleException e => (StatusFor(e.Kind), ApiErrorResponse.Create(e.Code, e.Message, e.Details, requestId: requestId)),

        PostgresException { SqlState: PostgresErrorCodes.CheckViolation or PostgresErrorCodes.NotNullViolation } =>
            (400, ApiErrorResponse.Create(ApiErrorCodes.ValidationError, "Request validation failed", requestId: requestId)),
        PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } =>
            (409, ApiErrorResponse.Create(ApiErrorCodes.Conflict, "Resource already exists", requestId: requestId)),
        PostgresException { SqlState: PostgresErrorCodes.ExclusionViolation } =>
            (409, ApiErrorResponse.Create(ApiErrorCodes.Conflict, "Resource conflict", requestId: requestId)),
        DbUpdateException { InnerException: PostgresException innerPostgres } =>
            Map(innerPostgres, requestId),

        _ => (500, ApiErrorResponse.Create(ApiErrorCodes.InternalError, "An unexpected error occurred", requestId: requestId)),
    };

    private static int StatusFor(FailureKind kind) => kind switch
    {
        FailureKind.BadRequest => StatusCodes.Status400BadRequest,
        FailureKind.Forbidden => StatusCodes.Status403Forbidden,
        FailureKind.TooManyRequests => StatusCodes.Status429TooManyRequests,
        FailureKind.Conflict => StatusCodes.Status409Conflict,
        _ => StatusCodes.Status422UnprocessableEntity,
    };

    [LoggerMessage(Level = LogLevel.Error, Message = "Unhandled error on {Method} {Path}")]
    private partial void LogUnexpectedError(Exception exception, string method, PathString path);

    [LoggerMessage(Level = LogLevel.Information, Message = "{Code} on {Method} {Path}")]
    private partial void LogExpectedError(string code, string method, PathString path);
}
