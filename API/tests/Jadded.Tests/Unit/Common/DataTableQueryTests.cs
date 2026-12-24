using Jadded.Application.Common;
using Jadded.Domain.Listings;

namespace Jadded.Tests.Unit.Common;

public sealed class DataTableQueryTests
{
    private static readonly DataTableFieldMap<Listing> Map = new DataTableFieldMap<Listing>()
        .AddString("title", x => x.Title, searchable: true)
        .AddString("description", x => x.Description, searchable: true)
        .AddString("condition", x => x.Condition)
        .AddDecimal("priceEgp", x => x.PriceEgp)
        .AddBool("hasDelivery", x => x.HasDelivery)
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
        var data = new List<Listing>
        {
            new() { Id = Guid.NewGuid(), Title = "A1", Description = "Alpha Desk", Condition = ListingConditions.NewSealed, PriceEgp = 300m, HasDelivery = true, CreatedAt = now.AddDays(-2) },
            new() { Id = Guid.NewGuid(), Title = "B1", Description = "Beta Fridge", Condition = ListingConditions.UsedGood, PriceEgp = 500m, HasDelivery = true, CreatedAt = now.AddDays(-1) },
            new() { Id = Guid.NewGuid(), Title = "C1", Description = "Gamma Sofa", Condition = ListingConditions.NeedsMaintenance, PriceEgp = 150m, HasDelivery = false, CreatedAt = now },
        }.AsQueryable();

        var request = new TestRequest(
            1,
            10,
            null,
            "priceEgp",
            "desc",
            [
                new ColumnFilterRule { Field = "condition", Operator = "in", Value = $"{ListingConditions.NewSealed},{ListingConditions.UsedGood}" },
                new ColumnFilterRule { Field = "priceEgp", Operator = "between", Value = "250", ValueTo = "600" },
                new ColumnFilterRule { Field = "hasDelivery", Operator = "eq", Value = "true" },
            ]);

        var results = Map.Apply(data, request).ToList();

        Assert.Equal(2, results.Count);
        Assert.Equal("B1", results[0].Title);
        Assert.Equal("A1", results[1].Title);
    }

    [Fact]
    public void Apply_SearchMatchesSearchableFieldsOnly()
    {
        var data = new List<Listing>
        {
            new() { Id = Guid.NewGuid(), Title = "EL-100", Description = "Studio Sofa", Condition = ListingConditions.NewSealed, PriceEgp = 120m, HasDelivery = true },
            new() { Id = Guid.NewGuid(), Title = "WS-200", Description = "Standing Desk", Condition = "studio", PriceEgp = 420m, HasDelivery = true },
        }.AsQueryable();

        var request = new TestRequest(1, 10, "studio", null, null, null);
        var results = Map.Apply(data, request).ToList();

        Assert.Single(results);
        Assert.Equal("EL-100", results[0].Title);
    }
}
