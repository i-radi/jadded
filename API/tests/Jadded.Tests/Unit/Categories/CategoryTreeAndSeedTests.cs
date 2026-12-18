using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Features.Categories;
using Jadded.Domain.Categories;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Categories;

public sealed class CategoryTreeAndSeedTests
{
    [Fact]
    public void Migration0006_Exists_Seeds6ParentsAnd37SubcategoriesIdempotently()
    {
        var migrationPath = FindRepoFile("db", "migrations", "0006_home_goods_categories.sql");
        Assert.True(File.Exists(migrationPath), $"Expected migration at {migrationPath}");

        var sql = File.ReadAllText(migrationPath);

        for (var i = 1; i <= 6; i++)
        {
            var parentId = $"30000000-0000-0000-0000-{i:D12}";
            Assert.Contains(parentId, sql, StringComparison.OrdinalIgnoreCase);
        }

        var subcategoryMatches = Regex.Matches(sql, @"31000000-[0-9a-fA-F-]+");
        Assert.Equal(37, subcategoryMatches.Count);

        Assert.Contains("refrigerators", sql, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("1500", sql);
        Assert.Contains("3000", sql);
        Assert.Contains("\"brand\"", sql);
        Assert.Contains("ON CONFLICT (id) DO NOTHING", sql, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ListCategoriesTreeHandler_ReturnsActiveParentsAndSubcategoriesOrderedByDisplayOrder()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"categories-{Guid.NewGuid():N}")
            .Options;
        await using var db = new ApplicationDBContext(options);

        var parent1Id = Guid.NewGuid();
        var parent2Id = Guid.NewGuid();
        var inactiveParentId = Guid.NewGuid();

        db.Categories.AddRange(
            new Category { Id = parent2Id, NameAr = "أثاث", NameEn = "Furniture", Slug = "furniture", IsActive = true, DisplayOrder = 2 },
            new Category { Id = parent1Id, NameAr = "أجهزة", NameEn = "Appliances", Slug = "appliances", IsActive = true, DisplayOrder = 1 },
            new Category { Id = inactiveParentId, NameAr = "مخفي", NameEn = "Hidden", Slug = "hidden", IsActive = false, DisplayOrder = 3 },
            new Category { Id = Guid.NewGuid(), ParentId = parent1Id, NameAr = "غسالات", NameEn = "Washers", Slug = "washers", IsActive = true, DisplayOrder = 2 },
            new Category { Id = Guid.NewGuid(), ParentId = parent1Id, NameAr = "ثلاجات", NameEn = "Refrigerators", Slug = "refrigerators", IsActive = true, DisplayOrder = 1, MinAllowedPriceEgp = 1500m, AutoApproveMaxPriceEgp = 3000m },
            new Category { Id = Guid.NewGuid(), ParentId = parent1Id, NameAr = "غير نشط", NameEn = "Inactive Sub", Slug = "inactive-sub", IsActive = false, DisplayOrder = 3 },
            new Category { Id = Guid.NewGuid(), ParentId = inactiveParentId, NameAr = "فرع مخفي", NameEn = "Hidden Sub", Slug = "hidden-sub", IsActive = true, DisplayOrder = 1 });
        await db.SaveChangesAsync();

        var handler = new ListCategoriesTreeHandler(db);
        var res = await handler.Handle(new ListCategoriesTreeRequest(), CancellationToken.None);

        Assert.True(res.Succeeded);
        Assert.Equal(2, res.Data!.Count);
        Assert.Equal("Appliances", res.Data[0].NameEn);
        Assert.Equal("Furniture", res.Data[1].NameEn);

        Assert.Equal(2, res.Data[0].Subcategories.Count);
        Assert.Equal("Refrigerators", res.Data[0].Subcategories[0].NameEn);
        Assert.Equal("Washers", res.Data[0].Subcategories[1].NameEn);
        Assert.Empty(res.Data[1].Subcategories);
    }

    private static string FindRepoFile(params string[] segments)
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(new[] { dir.FullName }.Concat(segments).ToArray());
            if (File.Exists(candidate))
            {
                return candidate;
            }
            dir = dir.Parent;
        }
        return Path.Combine(segments);
    }
}
