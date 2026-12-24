using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Features.Config;

namespace Jadded.Api.Controllers;

[Route("api/config")]
public sealed class ConfigController : AppControllerBase
{
    /// <summary>Flags and free-tier limits the clients read before sign-in.</summary>
    [HttpGet("public")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<PublicConfigDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetPublic(CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetPublicConfigRequest(), ct));
}
