using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminAudit;
using Jadded.Domain.Users;

namespace Jadded.Api.Controllers;

[Route("api/admin/audit")]
[Authorize(Roles = UserRoles.Admin)]
public sealed class AdminAuditController : AppControllerBase
{
    [HttpGet("export")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [Produces("text/csv")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Export(
        [FromQuery] string? actor = null,
        [FromQuery] string? entityType = null,
        [FromQuery] string? entityId = null,
        [FromQuery] string? from = null,
        [FromQuery] string? to = null,
        [FromQuery] string? sortDir = null,
        CancellationToken ct = default) =>
        CsvResult(await Mediator.Send(new ExportAdminAuditRequest(new AuditFilter(actor, Action(), entityType, entityId, from, to, sortDir)), ct));

    [HttpGet("paged")]
    [ProducesResponseType<ApiResponse<PagedResult<AdminAuditEntryDto>>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ListPaged(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? actor = null,
        [FromQuery] string? entityType = null,
        [FromQuery] string? entityId = null,
        [FromQuery] string? from = null,
        [FromQuery] string? to = null,
        [FromQuery] string? sortDir = null,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(
            new ListAdminAuditPagedRequest(page, pageSize, new AuditFilter(actor, Action(), entityType, entityId, from, to, sortDir)),
            ct));

    [HttpGet("actions")]
    [ProducesResponseType<ApiResponse<IReadOnlyList<string>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Actions(CancellationToken ct) =>
        NewResult(await Mediator.Send(new ListAuditActionsRequest(), ct));

    /// <summary>Read from the query string: MVC reserves the route value "action" for the method name.</summary>
    private string? Action()
    {
        var values = Request.Query["action"];
        return values.Count == 0 ? null : string.Join(',', values.ToArray());
    }
}
