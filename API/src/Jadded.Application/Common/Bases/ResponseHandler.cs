using System.Net;
using Jadded.Domain.Commons;

namespace Jadded.Application.Common.Bases;

#pragma warning disable CA1822
public class ResponseHandler
{
    public Response<T> Success<T>(T entity, string? message = null) =>
        new()
        {
            Data = entity,
            StatusCode = HttpStatusCode.OK,
            Succeeded = true,
            Message = message ?? "Success"
        };

    public Response<MediatR.Unit> Success(string? message = null) =>
        new()
        {
            Data = MediatR.Unit.Value,
            StatusCode = HttpStatusCode.OK,
            Succeeded = true,
            Message = message ?? "Success"
        };

    public Response<MediatR.Unit> NoContent(string? message = null) =>
        new()
        {
            Data = MediatR.Unit.Value,
            StatusCode = HttpStatusCode.NoContent,
            Succeeded = true,
            Message = message ?? "No Content"
        };

    public Response<T> Created<T>(T entity, string? message = null) =>
        new()
        {
            Data = entity,
            StatusCode = HttpStatusCode.Created,
            Succeeded = true,
            Message = message ?? "Created"
        };

    public Response<T> Accepted<T>(T entity, string? message = null) =>
        new()
        {
            Data = entity,
            StatusCode = HttpStatusCode.Accepted,
            Succeeded = true,
            Message = message ?? "Accepted"
        };

    public Response<T> Deleted<T>(string? message = null) =>
        new()
        {
            StatusCode = HttpStatusCode.OK,
            Succeeded = true,
            Message = message ?? "Deleted"
        };

    public Response<T> Unauthorized<T>(string? message = null) =>
        Unauthorized<T>(message, ApiErrorCodes.Unauthorized);

    public Response<T> Unauthorized<T>(string? message, string code) =>
        new()
        {
            StatusCode = HttpStatusCode.Unauthorized,
            Succeeded = false,
            ErrorCode = code,
            Message = message ?? "Unauthorized"
        };

    public Response<T> BadRequest<T>(string? message = null, string? code = ApiErrorCodes.BadRequest, object? details = null) =>
        new()
        {
            StatusCode = HttpStatusCode.BadRequest,
            Succeeded = false,
            ErrorCode = code ?? ApiErrorCodes.BadRequest,
            Message = message ?? "Bad Request",
            ErrorDetails = details
        };

    public Response<T> UnprocessableEntity<T>(string? message = null, string? code = ApiErrorCodes.UnprocessableEntity, object? details = null) =>
        new()
        {
            StatusCode = HttpStatusCode.UnprocessableEntity,
            Succeeded = false,
            ErrorCode = code ?? ApiErrorCodes.UnprocessableEntity,
            Message = message ?? "Unprocessable Entity",
            ErrorDetails = details
        };

    public Response<T> Unprocessable<T>(string? message = null, string? code = ApiErrorCodes.UnprocessableEntity, object? details = null) =>
        UnprocessableEntity<T>(message, code, details);

    public Response<T> NotFound<T>(string? message = null, string? code = ApiErrorCodes.NotFound) =>
        new()
        {
            StatusCode = HttpStatusCode.NotFound,
            Succeeded = false,
            ErrorCode = code ?? ApiErrorCodes.NotFound,
            Message = message ?? "Not Found"
        };

    public Response<T> Conflict<T>(string? message = null, string? code = ApiErrorCodes.Conflict, object? details = null) =>
        new()
        {
            StatusCode = HttpStatusCode.Conflict,
            Succeeded = false,
            ErrorCode = code ?? ApiErrorCodes.Conflict,
            Message = message ?? "Conflict",
            ErrorDetails = details
        };

    public Response<T> Forbidden<T>(string? message = null, string? code = ApiErrorCodes.Forbidden) =>
        new()
        {
            StatusCode = HttpStatusCode.Forbidden,
            Succeeded = false,
            ErrorCode = code ?? ApiErrorCodes.Forbidden,
            Message = message ?? "Forbidden"
        };

    public Response<T> TooManyRequests<T>(string? message = null, TimeSpan? retryAfter = null) =>
        TooManyRequests<T>(message, ApiErrorCodes.TooManyRequests, retryAfter);

    public Response<T> TooManyRequests<T>(string? message, string code, TimeSpan? retryAfter = null) =>
        new()
        {
            StatusCode = HttpStatusCode.TooManyRequests,
            Succeeded = false,
            ErrorCode = string.IsNullOrWhiteSpace(code) ? ApiErrorCodes.TooManyRequests : code,
            Message = message ?? "Too Many Requests",
            RetryAfter = retryAfter.HasValue ? Math.Max(1, (int)Math.Ceiling(retryAfter.Value.TotalSeconds)) : null
        };

    public Response<T> ServiceUnavailable<T>(string? message = null, string? code = null) =>
        new()
        {
            StatusCode = HttpStatusCode.ServiceUnavailable,
            Succeeded = false,
            ErrorCode = string.IsNullOrWhiteSpace(code) ? ApiErrorCodes.ExternalProviderError : code,
            Message = message ?? "Service Unavailable"
        };
}
