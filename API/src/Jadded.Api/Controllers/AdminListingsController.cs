using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminListings;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Users;

namespace Jadded.Api.Controllers;

[Route("api/admin/listings")]
[Authorize(Roles = UserRoles.Admin)]
public sealed class AdminListingsController : AppControllerBase
{
    [HttpGet("export")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [Produces("text/csv")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Export(
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] string? sortDir = null,
        [FromQuery] List<ColumnFilterRule>? filters = null,
        [FromQuery] string? status = null,
        CancellationToken ct = default) =>
        CsvResult(await Mediator.Send(new ExportAdminListingsRequest(new ListAdminListingsPagedRequest(1, 1, search, sortBy, sortDir, filters, status)), ct));

    [HttpGet("paged")]
    [ProducesResponseType<ApiResponse<PagedResult<AdminListingSummaryDto>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListPaged(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] string? sortDir = null,
        [FromQuery] List<ColumnFilterRule>? filters = null,
        [FromQuery] string? status = null,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(
            new ListAdminListingsPagedRequest(page, pageSize, search, sortBy, sortDir, filters, status),
            ct));

    /// <summary>Read-only view of a listing in any status, deleted ones included.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<ApiResponse<AdminListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Get(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetAdminListingRequest(id), ct));

    [HttpPost("{id:guid}/takedown")]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Takedown(Guid id, TakedownListingBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new TakedownListingRequest(id, body.Reason), ct));

    /// <summary>Removes only the listing's video.</summary>
    [HttpDelete("{id:guid}/video")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RemoveVideo(Guid id, RemoveListingVideoBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new RemoveListingVideoRequest(id, body.Reason), ct));
}
