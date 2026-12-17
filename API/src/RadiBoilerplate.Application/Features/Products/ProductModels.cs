using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Domain.Products;

namespace RadiBoilerplate.Application.Features.Products;

public sealed record ProductSummaryResponse(
    Guid Id,
    string Sku,
    string Name,
    string Description,
    string Category,
    decimal Price,
    string Currency,
    decimal Rating,
    int ReviewCount,
    bool InStock,
    string? Badge,
    DateTime CreatedAt,
    DateTime UpdatedAt);

public sealed record ProductDetailResponse(
    Guid Id,
    string Sku,
    string Name,
    string Description,
    string Category,
    decimal Price,
    string Currency,
    decimal Rating,
    int ReviewCount,
    bool InStock,
    string? Badge,
    DateTime CreatedAt,
    DateTime UpdatedAt);

internal static class ProductDataTableMap
{
    public static readonly DataTableFieldMap<Product> Instance = new DataTableFieldMap<Product>()
        .AddString("sku", x => x.Sku, searchable: true)
        .AddString("name", x => x.Name, searchable: true)
        .AddString("description", x => x.Description, searchable: true)
        .AddString("category", x => x.Category, searchable: true)
        .AddDecimal("price", x => x.Price)
        .AddString("currency", x => x.Currency)
        .AddDecimal("rating", x => x.Rating)
        .AddInt("reviewCount", x => x.ReviewCount)
        .AddBool("inStock", x => x.InStock)
        .AddString("badge", x => x.Badge)
        .AddDateTime("createdAt", x => x.CreatedAt, isDefaultDesc: true)
        .AddDateTime("updatedAt", x => x.UpdatedAt);
}
