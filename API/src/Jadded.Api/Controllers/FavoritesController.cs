using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Features.Favorites;
using Jadded.Application.Features.Listings;

namespace Jadded.Api.Controllers;

[Route("api/favorites")]
[Authorize]
public sealed class FavoritesController : AppControllerBase
{
    [HttpGet]
    [ProducesResponseType<ApiResponse<PagedResult<PublicListingSummaryDto>>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> List(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(new ListFavoriteListingsRequest(page, pageSize), ct));

    [HttpPost("{listingId:guid}")]
    [ProducesResponseType<ApiResponse<FavoriteStatusDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Add(Guid listingId, CancellationToken ct) =>
        NewResult(await Mediator.Send(new AddFavoriteListingRequest(listingId), ct));

    [HttpDelete("{listingId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Remove(Guid listingId, CancellationToken ct) =>
        NewResult(await Mediator.Send(new RemoveFavoriteListingRequest(listingId), ct));
}
