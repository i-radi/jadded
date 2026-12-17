using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Domain.Products;

public sealed class Product : BaseSoftDeleteAuditableEntity<Guid>
{
    public string Sku { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Category { get; set; } = ProductCategories.Electronics;
    public decimal Price { get; set; }
    public string Currency { get; set; } = "USD";
    public decimal Rating { get; set; }
    public int ReviewCount { get; set; }
    public bool InStock { get; set; } = true;
    public string? Badge { get; set; }
}

public static class ProductCategories
{
    public const string Electronics = "Electronics";
    public const string Workspace = "Workspace";
    public const string Audio = "Audio";
    public const string Accessories = "Accessories";

    public static readonly IReadOnlyList<string> All =
    [
        Electronics,
        Workspace,
        Audio,
        Accessories,
    ];
}
