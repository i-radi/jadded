using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminUsers;
using Jadded.Domain.Users;

namespace Jadded.Api.Controllers;

[Route("api/admin/users")]
[Authorize(Roles = UserRoles.Admin)]
public sealed class AdminUsersController : AppControllerBase
{
    [HttpGet("paged")]
    [ProducesResponseType<ApiResponse<PagedResult<AdminUserSummaryDto>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListPaged(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] string? sortDir = null,
        [FromQuery] List<ColumnFilterRule>? filters = null,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(new ListAdminUsersPagedRequest(page, pageSize, search, sortBy, sortDir, filters), ct));

    [HttpPost("{id:guid}/verify-merchant")]
    [ProducesResponseType<ApiResponse<AdminUserSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> VerifyMerchant(Guid id, VerifyMerchantBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new VerifyMerchantRequest(id, body.Verified, body.Note), ct));

    [HttpPost("{id:guid}/reclassify-merchant")]
    [ProducesResponseType<ApiResponse<AdminUserSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ReclassifyMerchant(Guid id, ReclassifyMerchantBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ReclassifyMerchantRequest(id, body.ShowroomName, body.Reason), ct));
}
