using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminReports;
using Jadded.Domain.Users;

namespace Jadded.Api.Controllers;

[Route("api/admin/reports")]
[Authorize(Roles = UserRoles.Admin)]
public sealed class AdminReportsController : AppControllerBase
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
        CsvResult(await Mediator.Send(new ExportAdminReportsRequest(new ListAdminReportsPagedRequest(1, 1, search, sortBy, sortDir, filters)), ct));

    [HttpGet("paged")]
    [ProducesResponseType<ApiResponse<PagedResult<AdminReportSummaryDto>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListPaged(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] string? sortDir = null,
        [FromQuery] List<ColumnFilterRule>? filters = null,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(
            new ListAdminReportsPagedRequest(page, pageSize, search, sortBy, sortDir, filters),
            ct));

    [HttpPost("listings/{listingId:guid}/uphold")]
    [ProducesResponseType<ApiResponse<ResolveReportsResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Uphold(Guid listingId, ResolveReportsBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new UpholdListingReportsRequest(listingId, body.Note), ct));

    [HttpPost("listings/{listingId:guid}/dismiss")]
    [ProducesResponseType<ApiResponse<ResolveReportsResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Dismiss(Guid listingId, ResolveReportsBody? body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new DismissListingReportsRequest(listingId, body?.Note), ct));
}
