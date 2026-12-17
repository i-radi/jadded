using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Domain.Products;

namespace RadiBoilerplate.Tests.Unit.Common;

public sealed class DataTableQueryTests
{
    private static readonly DataTableFieldMap<Product> Map = new DataTableFieldMap<Product>()
        .AddString("sku", x => x.Sku, searchable: true)
        .AddString("name", x => x.Name, searchable: true)
        .AddString("category", x => x.Category)
        .AddDecimal("price", x => x.Price)
        .AddBool("inStock", x => x.InStock)
        .AddDateTime("createdAt", x => x.CreatedAt, isDefaultDesc: true);

    private sealed record TestRequest(
        int Page,
        int PageSize,
        string? Search,
        string? SortBy,
        string? SortDir,
        IReadOnlyList<ColumnFilterRule>? Filters) : IDataTablePagedRequest;

    [Fact]
    public void Apply_FiltersByContainsInBetweenBoolAndSorts()
    {
        var now = new DateTime(2026, 6, 15, 0, 0, 0, DateTimeKind.Utc);
        var data = new List<Product>
        {
            new() { Id = Guid.NewGuid(), Sku = "A1", Name = "Alpha Desk", Category = "Workspace", Price = 300m, InStock = true, CreatedAt = now.AddDays(-2) },
            new() { Id = Guid.NewGuid(), Sku = "B1", Name = "Beta Monitor", Category = "Electronics", Price = 500m, InStock = true, CreatedAt = now.AddDays(-1) },
            new() { Id = Guid.NewGuid(), Sku = "C1", Name = "Gamma Headset", Category = "Audio", Price = 150m, InStock = false, CreatedAt = now },
        }.AsQueryable();

        var request = new TestRequest(
            1,
            10,
            null,
            "price",
            "desc",
            [
                new ColumnFilterRule { Field = "category", Operator = "in", Value = "Workspace,Electronics" },
                new ColumnFilterRule { Field = "price", Operator = "between", Value = "250", ValueTo = "600" },
                new ColumnFilterRule { Field = "inStock", Operator = "eq", Value = "true" },
            ]);

        var results = Map.Apply(data, request).ToList();

        Assert.Equal(2, results.Count);
        Assert.Equal("B1", results[0].Sku);
        Assert.Equal("A1", results[1].Sku);
    }

    [Fact]
    public void Apply_SearchMatchesSearchableFieldsOnly()
    {
        var data = new List<Product>
        {
            new() { Id = Guid.NewGuid(), Sku = "EL-100", Name = "Studio Mic", Category = "Audio", Price = 120m, InStock = true },
            new() { Id = Guid.NewGuid(), Sku = "WS-200", Name = "Standing Desk", Category = "Workspace", Price = 420m, InStock = true },
        }.AsQueryable();

        var request = new TestRequest(1, 10, "studio", null, null, null);
        var results = Map.Apply(data, request).ToList();

        Assert.Single(results);
        Assert.Equal("EL-100", results[0].Sku);
    }
}
