using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminGeo;
using Jadded.Domain.Users;

namespace Jadded.Api.Controllers;

[Route("api/admin/geo")]
[Authorize(Roles = UserRoles.Admin)]
public sealed class AdminGeoController : AppControllerBase
{
    [HttpGet("governorates/export")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [Produces("text/csv")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> ExportGovernorates(
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] string? sortDir = null,
        [FromQuery] List<ColumnFilterRule>? filters = null,
        CancellationToken ct = default) =>
        CsvResult(await Mediator.Send(new ExportAdminGovernoratesRequest(new ListAdminGovernoratesPagedRequest(1, 1, search, sortBy, sortDir, filters)), ct));

    [HttpGet("governorates/{governorateId:guid}/districts/export")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [Produces("text/csv")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> ExportDistricts(Guid governorateId, CancellationToken ct) =>
        CsvResult(await Mediator.Send(new ExportAdminDistrictsRequest(governorateId), ct));

    [HttpGet("governorates/paged")]
    [ProducesResponseType<ApiResponse<PagedResult<AdminGovernorateSummaryDto>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListGovernoratesPaged(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] string? sortDir = null,
        [FromQuery] List<ColumnFilterRule>? filters = null,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(
            new ListAdminGovernoratesPagedRequest(page, pageSize, search, sortBy, sortDir, filters),
            ct));

    [HttpGet("governorates/{governorateId:guid}/districts")]
    [ProducesResponseType<ApiResponse<IReadOnlyList<AdminDistrictSummaryDto>>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ListDistricts(Guid governorateId, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ListAdminDistrictsRequest(governorateId), ct));

    [HttpPatch("governorates/{id:guid}")]
    [ProducesResponseType<ApiResponse<AdminGovernorateSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> ToggleGovernorate(Guid id, ToggleGovernorateBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ToggleGovernorateRequest(id, body.IsActive), ct));

    [HttpPost("districts")]
    [ProducesResponseType<ApiResponse<AdminDistrictSummaryDto>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> CreateDistrict(CreateDistrictRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    [HttpPut("districts/{id:guid}")]
    [ProducesResponseType<ApiResponse<AdminDistrictSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> UpdateDistrict(Guid id, UpdateDistrictBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(
            new UpdateDistrictRequest(
                id,
                body.NameAr,
                body.NameEn,
                body.Slug,
                body.Latitude,
                body.Longitude,
                body.DisplayOrder,
                body.IsActive),
            ct));

    [HttpPatch("districts/{id:guid}")]
    [ProducesResponseType<ApiResponse<AdminDistrictSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> ToggleDistrict(Guid id, ToggleDistrictBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ToggleDistrictRequest(id, body.IsActive), ct));
}
