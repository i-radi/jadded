using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Bases;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Products;

namespace RadiBoilerplate.Application.Features.Products;

public sealed record ListProductsRequest(
    string? Search,
    string? Category,
    bool? InStock,
    int? Limit,
    string? Cursor) : IRequest<Response<List<ProductSummaryResponse>>>, IKeysetPagedRequest;

public sealed class ListProductsRequestValidator : AbstractValidator<ListProductsRequest>
{
    public ListProductsRequestValidator()
    {
        this.AddDateTimePagingRules();
        RuleFor(x => x.Search).OptionalText("Search", 120);
        RuleFor(x => x.Category)
            .Must(c => c is null || ProductCategories.All.Contains(c.Trim(), StringComparer.OrdinalIgnoreCase))
            .When(x => !string.IsNullOrWhiteSpace(x.Category))
            .WithErrorCode("INVALID_CATEGORY")
            .WithMessage("Category is invalid.");
    }
}

public sealed class ListProductsHandler(
    IApplicationDBContext db,
    IRequestHeaderAccessor headers)
    : ResponseHandler, IRequestHandler<ListProductsRequest, Response<List<ProductSummaryResponse>>>
{
    private const int DefaultLimit = 20;

    public async Task<Response<List<ProductSummaryResponse>>> Handle(ListProductsRequest request, CancellationToken cancellationToken)
    {
        var query = db.Products.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(request.Category))
        {
            var category = request.Category.Trim().ToLowerInvariant();
#pragma warning disable CA1304, CA1311, CA1862
            query = query.Where(x => x.Category.ToLower() == category);
#pragma warning restore CA1304, CA1311, CA1862
        }

        if (request.InStock.HasValue)
        {
            var inStock = request.InStock.Value;
            query = query.Where(x => x.InStock == inStock);
        }

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var term = request.Search.Trim().ToLowerInvariant();
#pragma warning disable CA1304, CA1311, CA1862
            query = query.Where(x =>
                x.Sku.ToLower().Contains(term)
                || x.Name.ToLower().Contains(term)
                || x.Category.ToLower().Contains(term));
#pragma warning restore CA1304, CA1311, CA1862
        }

        if (KeysetCursor.TryDecode(request.Cursor, out DateTime cursorAt, out Guid cursorId))
        {
            query = query.Where(x =>
                x.CreatedAt < cursorAt
                || (x.CreatedAt == cursorAt && x.Id.CompareTo(cursorId) < 0));
        }

        var limit = request.Limit ?? DefaultLimit;

        var rows = await query
            .OrderByDescending(x => x.CreatedAt)
            .ThenByDescending(x => x.Id)
            .Take(limit + 1)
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

        KeysetCursor.ApplyNextCursor(rows, limit, headers, r => KeysetCursor.Encode(r.CreatedAt, r.Id));

        return Success(rows);
    }
}
