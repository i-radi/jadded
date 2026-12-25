using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminCategories;
using Jadded.Domain.Users;

namespace Jadded.Api.Controllers;

[Route("api/admin/categories")]
[Authorize(Roles = UserRoles.Admin)]
public sealed class AdminCategoriesController : AppControllerBase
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
        [FromQuery] Guid? parentId = null,
        CancellationToken ct = default) =>
        CsvResult(await Mediator.Send(new ExportAdminCategoriesRequest(new ListAdminCategoriesPagedRequest(1, 1, search, sortBy, sortDir, filters, parentId)), ct));

    [HttpGet("paged")]
    [ProducesResponseType<ApiResponse<PagedResult<AdminCategorySummaryDto>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListPaged(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] string? sortDir = null,
        [FromQuery] List<ColumnFilterRule>? filters = null,
        [FromQuery] Guid? parentId = null,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(
            new ListAdminCategoriesPagedRequest(page, pageSize, search, sortBy, sortDir, filters, parentId),
            ct));

    [HttpPost]
    [ProducesResponseType<ApiResponse<AdminCategorySummaryDto>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Create(CreateCategoryBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(
            new CreateCategoryRequest(
                body.ParentId,
                body.NameAr,
                body.NameEn,
                body.Slug,
                body.Icon,
                body.AttributeSchemaJson,
                body.MinAllowedPriceEgp,
                body.AutoApproveMaxPriceEgp,
                body.ForceAdminReview,
                body.IsActive,
                body.DisplayOrder,
                body.AllowsVideo),
            ct));

    [HttpPut("{id:guid}")]
    [ProducesResponseType<ApiResponse<AdminCategorySummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Update(Guid id, UpdateCategoryBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(
            new UpdateCategoryRequest(
                id,
                body.ParentId,
                body.NameAr,
                body.NameEn,
                body.Slug,
                body.Icon,
                body.AttributeSchemaJson,
                body.MinAllowedPriceEgp,
                body.AutoApproveMaxPriceEgp,
                body.ForceAdminReview,
                body.IsActive,
                body.DisplayOrder,
                body.AllowsVideo),
            ct));

    [HttpPatch("{id:guid}/status")]
    [ProducesResponseType<ApiResponse<AdminCategorySummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> ToggleStatus(Guid id, ToggleCategoryStatusBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ToggleCategoryStatusRequest(id, body.IsActive), ct));
}
