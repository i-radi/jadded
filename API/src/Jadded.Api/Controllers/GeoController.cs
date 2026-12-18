using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Features.Geo;

namespace Jadded.Api.Controllers;

[Route("api/geo")]
public sealed class GeoController : AppControllerBase
{
    [HttpGet("catalog")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<IReadOnlyList<GovernorateCatalogDto>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCatalog(CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetGeoCatalogRequest(), ct));

    [HttpGet("active")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<IReadOnlyList<GovernorateCatalogDto>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetActive(CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetActiveGeoRequest(), ct));

    [HttpPost("waitlist")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<JoinGeoWaitlistResponse>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiResponse<JoinGeoWaitlistResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> JoinWaitlist(JoinGeoWaitlistRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));
}
