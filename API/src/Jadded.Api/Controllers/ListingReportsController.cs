using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Features.Listings;

namespace Jadded.Api.Controllers;

[Route("api/listings/{listingId:guid}/reports")]
[Authorize]
[EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
public sealed class ListingReportsController : AppControllerBase
{
    [HttpPost]
    [ProducesResponseType<ApiResponse<CreateListingReportResponse>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create(Guid listingId, CreateListingReportBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new CreateListingReportRequest(listingId, body.Reason, body.Details), ct));
}
