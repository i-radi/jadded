using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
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
        CsvResult(await Mediator.Send(new ExportAdminUsersRequest(new ListAdminUsersPagedRequest(1, 1, search, sortBy, sortDir, filters)), ct));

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

    [HttpPost("{id:guid}/reclassify-individual")]
    [ProducesResponseType<ApiResponse<AdminUserSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> ReclassifyIndividual(Guid id, ReclassifyIndividualBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ReclassifyIndividualRequest(id, body.Reason), ct));

    [HttpPut("{id:guid}/listing-limit")]
    [ProducesResponseType<ApiResponse<AdminUserSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> SetListingLimit(Guid id, SetListingLimitBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new SetListingLimitOverrideRequest(id, body.Limit, body.Until, body.Reason), ct));

    [HttpDelete("{id:guid}/listing-limit")]
    [ProducesResponseType<ApiResponse<AdminUserSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ClearListingLimit(Guid id, ClearListingLimitBody? body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ClearListingLimitOverrideRequest(id, body?.Reason), ct));

    [HttpPost("{id:guid}/verify-phone")]
    [ProducesResponseType<ApiResponse<AdminUserSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> VerifyPhone(Guid id, AdminPhoneActionBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new VerifyUserPhoneRequest(id, body.Reason), ct));

    [HttpPost("{id:guid}/clear-phone")]
    [ProducesResponseType<ApiResponse<AdminUserSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ClearPhone(Guid id, AdminPhoneActionBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ClearUserPhoneRequest(id, body.Reason), ct));

    /// <summary>Deletes an account for someone who asked support to. Same effects as self-service deletion.</summary>
    [HttpPost("{id:guid}/delete-account")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DeleteAccount(Guid id, DeleteUserAccountBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new DeleteUserAccountRequest(id, body.Reason), ct));

    [HttpPost("{id:guid}/ban")]
    [ProducesResponseType<ApiResponse<AdminUserSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Ban(Guid id, BanUserBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new BanUserRequest(id, body.Reason), ct));

    [HttpPost("{id:guid}/unban")]
    [ProducesResponseType<ApiResponse<AdminUserSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Unban(Guid id, UnbanUserBody? body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new UnbanUserRequest(id, body?.Note), ct));

    [HttpPost("{id:guid}/role")]
    [ProducesResponseType<ApiResponse<AdminUserSummaryDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> UpdateRole(Guid id, UpdateUserRoleBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new UpdateUserRoleRequest(id, body.Role, body.Reason), ct));
}
