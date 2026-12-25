using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Jadded.Api.Base;
using Jadded.Application.Features.Jobs;

namespace Jadded.Api.Controllers;

/// <summary>
/// Called hourly by Cloud Scheduler. Anonymous by design: the shared <c>X-Jobs-Secret</c> header is the
/// only credential.
/// </summary>
[Route("api/internal/jobs")]
[AllowAnonymous]
[ApiExplorerSettings(IgnoreApi = true)]
public sealed class InternalJobsController : AppControllerBase
{
    [HttpPost("run")]
    public async Task<IActionResult> Run(CancellationToken ct) =>
        NewResult(await Mediator.Send(new RunScheduledJobsRequest(), ct));
}
