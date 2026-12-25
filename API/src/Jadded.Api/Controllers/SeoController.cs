using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Features.Seo;

namespace Jadded.Api.Controllers;

/// <summary>Public data for landing pages and sitemaps (STORY-059).</summary>
[Route("api/seo")]
[AllowAnonymous]
public sealed class SeoController : AppControllerBase
{
    [HttpGet("landing")]
    [ProducesResponseType<ApiResponse<SeoLandingDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Landing(CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetSeoLandingRequest(), ct));

    [HttpGet("resolve")]
    [ProducesResponseType<ApiResponse<SeoResolveDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Resolve(
        [FromQuery] string? category = null,
        [FromQuery] string? district = null,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(new ResolveSeoSlugsRequest(category, district), ct));

    [HttpGet("listings")]
    [ProducesResponseType<ApiResponse<PagedResult<SeoListingDto>>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Listings(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = ListSeoListingsHandler.MaxPageSize,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(new ListSeoListingsRequest(page, pageSize), ct));
}
