using System.Globalization;
using System.Net;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Domain.Commons;

namespace Jadded.Api.Base;

[ApiController]
public abstract class AppControllerBase : ControllerBase
{
    private IMediator? _mediatorInstance;
    protected IMediator Mediator => _mediatorInstance ??= HttpContext.RequestServices.GetRequiredService<IMediator>();

    /// <summary>A CSV download, or the usual error envelope.</summary>
    protected IActionResult CsvResult(Response<CsvFile> response)
    {
        ArgumentNullException.ThrowIfNull(response);
        if (response.Data is not { } file)
        {
            return NewResult(response);
        }

        Response.Headers.CacheControl = "private, no-store";
        Response.Headers.ContentDisposition = $"attachment; filename=\"{file.FileName}\"";
        return File(file.Content, "text/csv; charset=utf-8");
    }

    protected IActionResult NewResult<T>(Response<T> response)
    {
        ArgumentNullException.ThrowIfNull(response);

        var requestId = HttpContext?.TraceIdentifier;

        switch (response.StatusCode)
        {
            case HttpStatusCode.NoContent:
                return new NoContentResult();

            case HttpStatusCode.OK:
                return new OkObjectResult(ApiResponse.Ok(response.Data, requestId));

            case HttpStatusCode.Created:
                return new ObjectResult(ApiResponse.Ok(response.Data, requestId))
                {
                    StatusCode = StatusCodes.Status201Created
                };

            case HttpStatusCode.Accepted:
                return new ObjectResult(ApiResponse.Ok(response.Data, requestId))
                {
                    StatusCode = StatusCodes.Status202Accepted
                };

            case HttpStatusCode.Unauthorized:
                return new UnauthorizedObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.Unauthorized, response.Message ?? "Authentication required", requestId: requestId));

            case HttpStatusCode.Forbidden:
                return new ObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.Forbidden, response.Message ?? "Access denied", requestId: requestId))
                {
                    StatusCode = StatusCodes.Status403Forbidden
                };

            case HttpStatusCode.BadRequest:
                return new BadRequestObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.BadRequest, response.Message ?? "Bad request", response.ErrorDetails, requestId: requestId));

            case HttpStatusCode.NotFound:
                return new NotFoundObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.NotFound, response.Message ?? "Resource not found", requestId: requestId));

            case HttpStatusCode.UnprocessableEntity:
                return new UnprocessableEntityObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.UnprocessableEntity, response.Message ?? "Unprocessable entity", response.ErrorDetails, requestId: requestId));

            case HttpStatusCode.Conflict:
                return new ConflictObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.Conflict, response.Message ?? "Conflict", response.ErrorDetails, requestId: requestId));

            case HttpStatusCode.TooManyRequests:
                if (response.RetryAfter is > 0)
                {
                    HttpContext!.Response.Headers.RetryAfter = response.RetryAfter.Value.ToString(CultureInfo.InvariantCulture);
                }

                return new ObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.TooManyRequests, response.Message ?? "Too many requests", requestId: requestId))
                {
                    StatusCode = StatusCodes.Status429TooManyRequests
                };

            default:
                var status = (int)response.StatusCode;
                if (status < 400)
                {
                    return new ObjectResult(ApiResponse.Ok(response.Data, requestId)) { StatusCode = status };
                }

                return new ObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.BadRequest, response.Message ?? "Request failed", response.ErrorDetails, requestId: requestId))
                {
                    StatusCode = status
                };
        }
    }
}
