using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Features.AdminDashboard;
using Jadded.Domain.Users;

namespace Jadded.Api.Controllers;

[Route("api/admin/dashboard")]
[Authorize(Roles = UserRoles.Admin)]
public sealed class AdminDashboardController : AppControllerBase
{
    [HttpGet]
    [ProducesResponseType<ApiResponse<AdminDashboardDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        Response.Headers.CacheControl = "no-store";
        return NewResult(await Mediator.Send(new GetAdminDashboardRequest(), ct));
    }
}
