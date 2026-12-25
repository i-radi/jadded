using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Features.AdminAlerts;
using Jadded.Domain.Users;

namespace Jadded.Api.Controllers;

[Route("api/admin/settings/alerts")]
[Authorize(Roles = UserRoles.Admin)]
public sealed class AdminAlertsController : AppControllerBase
{
    [HttpGet]
    [ProducesResponseType<ApiResponse<AlertSettingsDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Get(CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetAlertSettingsRequest(), ct));

    [HttpPut]
    [ProducesResponseType<ApiResponse<AlertSettingsDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Update(AlertSettingsDto body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new UpdateAlertSettingsRequest(body), ct));
}
