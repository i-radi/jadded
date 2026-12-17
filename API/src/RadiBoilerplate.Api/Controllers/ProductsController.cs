using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RadiBoilerplate.Api.Base;
using RadiBoilerplate.Api.Http;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Features.Products;

namespace RadiBoilerplate.Api.Controllers;

[Route("api/products")]
public sealed class ProductsController : AppControllerBase
{
    [HttpGet]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<List<ProductSummaryResponse>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] string? search,
        [FromQuery] string? category,
        [FromQuery] bool? inStock,
        [FromQuery] int? limit,
        [FromQuery] string? cursor,
        CancellationToken ct) =>
        NewResult(await Mediator.Send(new ListProductsRequest(search, category, inStock, limit, cursor), ct));

    [HttpGet("paged")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<PagedResult<ProductSummaryResponse>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListPaged(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] string? sortDir = null,
        [FromQuery] List<ColumnFilterRule>? filters = null,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(new ListProductsPagedRequest(page, pageSize, search, sortBy, sortDir, filters), ct));

    [HttpGet("{id:guid}")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<ProductDetailResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetProductByIdRequest(id), ct));

    [HttpPost]
    [Authorize]
    [ProducesResponseType<ApiResponse<ProductDetailResponse>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create(CreateProductRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    [HttpPut("{id:guid}")]
    [Authorize]
    [ProducesResponseType<ApiResponse<ProductDetailResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update(Guid id, UpdateProductRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request with { Id = id }, ct));

    [HttpDelete("{id:guid}")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new DeleteProductRequest(id), ct));
}
