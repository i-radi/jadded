using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Api.Http;

internal sealed partial class ApiExceptionHandler(
    ILogger<ApiExceptionHandler> logger,
    IErrorLogService errorLogService) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        var (status, body) = Map(exception);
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
                cancellationToken: cancellationToken);
        }
        else
        {
            LogExpectedError(body.Error.Code, context.Request.Method, context.Request.Path);
        }

        await context.Response.WriteAsJsonAsync(body, cancellationToken);
        return true;
    }

    private static (int Status, ApiErrorResponse Body) Map(Exception exception) => exception switch
    {
        ValidationException e => (400, ApiErrorResponse.Create(ApiErrorCodes.ValidationError, "Request validation failed", e.Details, e.FieldCodes)),
        UnauthorizedException e => (401, ApiErrorResponse.Create(ApiErrorCodes.Unauthorized, e.Message)),
        NotFoundException e => (404, ApiErrorResponse.Create(e.Code, "Resource not found")),
        ForbiddenException => (403, ApiErrorResponse.Create(ApiErrorCodes.Forbidden, "You do not have permission to perform this action")),
        ConflictException e => (409, ApiErrorResponse.Create(ApiErrorCodes.Conflict, e.Message)),
        DbUpdateConcurrencyException => (409, ApiErrorResponse.Create(ApiErrorCodes.ConcurrencyConflict, "The record was modified by another request. Please refresh and try again.")),
        BusinessRuleException e => (StatusFor(e.Kind), ApiErrorResponse.Create(e.Code, e.Message, e.Details)),

        PostgresException { SqlState: PostgresErrorCodes.CheckViolation or PostgresErrorCodes.NotNullViolation } =>
            (400, ApiErrorResponse.Create(ApiErrorCodes.ValidationError, "Request validation failed")),
        PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } =>
            (409, ApiErrorResponse.Create(ApiErrorCodes.Conflict, "Resource already exists")),
        PostgresException { SqlState: PostgresErrorCodes.ExclusionViolation } =>
            (409, ApiErrorResponse.Create(ApiErrorCodes.Conflict, "Resource conflict")),
        DbUpdateException { InnerException: PostgresException innerPostgres } =>
            Map(innerPostgres),

        _ => (500, ApiErrorResponse.Create(ApiErrorCodes.InternalError, "An unexpected error occurred")),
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
