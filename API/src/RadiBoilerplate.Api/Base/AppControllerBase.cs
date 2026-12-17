using System.Globalization;
using System.Net;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using RadiBoilerplate.Api.Http;
using RadiBoilerplate.Application.Common.Bases;
using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Api.Base;

[ApiController]
public abstract class AppControllerBase : ControllerBase
{
    private IMediator? _mediatorInstance;
    protected IMediator Mediator => _mediatorInstance ??= HttpContext.RequestServices.GetRequiredService<IMediator>();

    protected IActionResult NewResult<T>(Response<T> response)
    {
        ArgumentNullException.ThrowIfNull(response);

        switch (response.StatusCode)
        {
            case HttpStatusCode.NoContent:
                return new NoContentResult();

            case HttpStatusCode.OK:
                return new OkObjectResult(ApiResponse.Ok(response.Data));

            case HttpStatusCode.Created:
                return new ObjectResult(ApiResponse.Ok(response.Data))
                {
                    StatusCode = StatusCodes.Status201Created
                };

            case HttpStatusCode.Accepted:
                return new ObjectResult(ApiResponse.Ok(response.Data))
                {
                    StatusCode = StatusCodes.Status202Accepted
                };

            case HttpStatusCode.Unauthorized:
                return new UnauthorizedObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.Unauthorized, response.Message ?? "Authentication required"));

            case HttpStatusCode.Forbidden:
                return new ObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.Forbidden, response.Message ?? "Access denied"))
                {
                    StatusCode = StatusCodes.Status403Forbidden
                };

            case HttpStatusCode.BadRequest:
                return new BadRequestObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.BadRequest, response.Message ?? "Bad request", response.ErrorDetails));

            case HttpStatusCode.NotFound:
                return new NotFoundObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.NotFound, response.Message ?? "Resource not found"));

            case HttpStatusCode.UnprocessableEntity:
                return new UnprocessableEntityObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.UnprocessableEntity, response.Message ?? "Unprocessable entity", response.ErrorDetails));

            case HttpStatusCode.Conflict:
                return new ConflictObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.Conflict, response.Message ?? "Conflict", response.ErrorDetails));

            case HttpStatusCode.TooManyRequests:
                if (response.RetryAfter is > 0)
                {
                    HttpContext.Response.Headers.RetryAfter = response.RetryAfter.Value.ToString(CultureInfo.InvariantCulture);
                }

                return new ObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.TooManyRequests, response.Message ?? "Too many requests"))
                {
                    StatusCode = StatusCodes.Status429TooManyRequests
                };

            default:
                var status = (int)response.StatusCode;
                if (status < 400)
                {
                    return new ObjectResult(ApiResponse.Ok(response.Data)) { StatusCode = status };
                }

                return new ObjectResult(
                    ApiErrorResponse.Create(response.ErrorCode ?? ApiErrorCodes.BadRequest, response.Message ?? "Request failed", response.ErrorDetails))
                {
                    StatusCode = status
                };
        }
    }
}
