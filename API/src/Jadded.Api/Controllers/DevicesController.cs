using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Features.Devices;

namespace Jadded.Api.Controllers;

[Route("api/devices")]
[Authorize]
public sealed class DevicesController : AppControllerBase
{
    /// <summary>Registers this device for push; a token already known moves to the signed-in user.</summary>
    [HttpPost("push-token")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> RegisterPushToken(RegisterPushTokenBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new RegisterPushTokenRequest(body.Token, body.Platform), ct));

    [HttpDelete("push-token")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> RemovePushToken([FromBody] RemovePushTokenBody? body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new RemovePushTokenRequest(body?.Token), ct));
}
