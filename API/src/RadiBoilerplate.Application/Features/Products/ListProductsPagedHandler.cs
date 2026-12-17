using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Bases;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.Application.Features.Products;

public sealed record ListProductsPagedRequest(
    int Page,
    int PageSize,
    string? Search,
    string? SortBy,
    string? SortDir,
    IReadOnlyList<ColumnFilterRule>? Filters)
    : IRequest<Response<PagedResult<ProductSummaryResponse>>>, IDataTablePagedRequest;

public sealed class ListProductsPagedRequestValidator : AbstractValidator<ListProductsPagedRequest>
{
    public ListProductsPagedRequestValidator()
    {
        this.AddOffsetPagingRules();
        RuleFor(x => x.Search).OptionalText("Search", 120);
        RuleFor(x => x.SortBy).OptionalText("SortBy", 64);
        RuleFor(x => x.SortDir)
            .Must(d => string.IsNullOrWhiteSpace(d)
                || string.Equals(d, "asc", StringComparison.OrdinalIgnoreCase)
                || string.Equals(d, "desc", StringComparison.OrdinalIgnoreCase))
            .WithErrorCode("INVALID_SORT_DIR")
            .WithMessage("SortDir must be 'asc' or 'desc'.");
    }
}

public sealed class ListProductsPagedHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<ListProductsPagedRequest, Response<PagedResult<ProductSummaryResponse>>>
{
    public async Task<Response<PagedResult<ProductSummaryResponse>>> Handle(ListProductsPagedRequest request, CancellationToken cancellationToken)
    {
        var query = ProductDataTableMap.Instance.Apply(db.Products.AsNoTracking(), request);

        var total = await query.CountAsync(cancellationToken);

        var items = await query
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .Select(x => new ProductSummaryResponse(
                x.Id,
                x.Sku,
                x.Name,
                x.Description,
                x.Category,
                x.Price,
                x.Currency,
                x.Rating,
                x.ReviewCount,
                x.InStock,
                x.Badge,
                x.CreatedAt,
                x.UpdatedAt))
            .ToListAsync(cancellationToken);

        return Success(new PagedResult<ProductSummaryResponse>(items, request.Page, request.PageSize, total));
    }
}
