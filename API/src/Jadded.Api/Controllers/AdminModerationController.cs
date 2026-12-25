using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminModeration;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Users;

namespace Jadded.Api.Controllers;

[Route("api/admin/listings/moderation")]
[Authorize(Roles = UserRoles.Admin)]
public sealed class AdminModerationController : AppControllerBase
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
        CancellationToken ct = default) =>
        CsvResult(await Mediator.Send(new ExportModerationQueueRequest(new ListModerationQueuePagedRequest(1, 1, search, sortBy, sortDir, filters)), ct));

    [HttpGet("paged")]
    [ProducesResponseType<ApiResponse<PagedResult<ModerationQueueItemDto>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListPaged(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] string? sortDir = null,
        [FromQuery] List<ColumnFilterRule>? filters = null,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(
            new ListModerationQueuePagedRequest(page, pageSize, search, sortBy, sortDir, filters),
            ct));

    [HttpPost("{id:guid}/approve")]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Approve(Guid id, ModerationActionBody? body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ApproveListingRequest(id, body?.Note), ct));

    [HttpPost("{id:guid}/needs-revision")]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> NeedsRevision(Guid id, ModerationActionBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new RequestListingRevisionRequest(id, body.Note), ct));

    [HttpPost("{id:guid}/reject")]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Reject(Guid id, ModerationActionBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new RejectListingRequest(id, body.Note), ct));
}
