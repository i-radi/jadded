using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RadiBoilerplate.Api.Base;
using RadiBoilerplate.Api.Http;
using RadiBoilerplate.Application.Features.Items;

namespace RadiBoilerplate.Api.Controllers;

[Route("api/items")]
public sealed class ItemsController : AppControllerBase
{
    [HttpGet]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<List<ItemSummaryResponse>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int? limit,
        [FromQuery] string? cursor,
        CancellationToken ct) =>
        NewResult(await Mediator.Send(new ListItemsRequest(search, status, limit, cursor), ct));

    [HttpGet("{id:guid}")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<ItemDetailResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetItemByIdRequest(id), ct));

    [HttpPost]
    [Authorize]
    [ProducesResponseType<ApiResponse<CreateItemResponse>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create(CreateItemRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    [HttpPut("{id:guid}")]
    [Authorize]
    [ProducesResponseType<ApiResponse<ItemDetailResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update(Guid id, UpdateItemRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request with { Id = id }, ct));

    [HttpDelete("{id:guid}")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new DeleteItemRequest(id), ct));
}
