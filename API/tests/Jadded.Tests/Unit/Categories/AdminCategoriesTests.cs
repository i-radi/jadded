using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminCategories;
using Jadded.Domain.Categories;
using Jadded.Domain.Commons;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Categories;

public sealed class AdminCategoriesTests
{
    [Fact]
    public async Task CreateCategoryHandler_CreatesRootAndSubcategory_AndEnforcesValidationRules()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var handler = new CreateCategoryHandler(db, new TestCurrentUser(Guid.NewGuid(), "admin@jadded.eg"), clock);

        // Invalid price range -> 422 INVALID_CATEGORY_PRICE_RANGE
        var badPrice = await handler.Handle(
            new CreateCategoryRequest(null, "أثاث", "Furniture", "furniture", null, "{\"fields\":[]}", 1000m, 500m, false),
            CancellationToken.None);
        Assert.False(badPrice.Succeeded);
        Assert.Equal((HttpStatusCode)422, badPrice.StatusCode);
        Assert.Equal(ApiErrorCodes.InvalidCategoryPriceRange, badPrice.ErrorCode);

        // Missing parent -> 404 CATEGORY_NOT_FOUND
        var missingParent = await handler.Handle(
            new CreateCategoryRequest(Guid.NewGuid(), "كراسي", "Chairs", "chairs", null, "{\"fields\":[]}", 100m, 0m, false),
            CancellationToken.None);
        Assert.False(missingParent.Succeeded);
        Assert.Equal(HttpStatusCode.NotFound, missingParent.StatusCode);
        Assert.Equal(ApiErrorCodes.CategoryNotFound, missingParent.ErrorCode);

        // Create root category (IsActive defaults to true when null)
        var rootRes = await handler.Handle(
            new CreateCategoryRequest(null, "أثاث", "Furniture", "furniture", "sofa", "{\"fields\":[]}", 500m, 2000m, false, null, 1),
            CancellationToken.None);
        Assert.True(rootRes.Succeeded);
        Assert.Equal(HttpStatusCode.Created, rootRes.StatusCode);
        Assert.True(rootRes.Data!.IsActive);
        var rootId = rootRes.Data.Id;

        // Duplicate slug -> 409 CATEGORY_SLUG_DUPLICATE
        var dupSlug = await handler.Handle(
            new CreateCategoryRequest(null, "أثاث 2", "Furniture 2", "FURNITURE", null, "{\"fields\":[]}", 0m, 0m, false),
            CancellationToken.None);
        Assert.False(dupSlug.Succeeded);
        Assert.Equal(HttpStatusCode.Conflict, dupSlug.StatusCode);
        Assert.Equal(ApiErrorCodes.CategorySlugDuplicate, dupSlug.ErrorCode);

        // Create subcategory
        var subRes = await handler.Handle(
            new CreateCategoryRequest(rootId, "كنب", "Sofas", "sofas", null, "{\"fields\":[]}", 500m, 3000m, false),
            CancellationToken.None);
        Assert.True(subRes.Succeeded);
        Assert.Equal(rootId, subRes.Data!.ParentId);

        // 3rd-level nesting -> 422 CATEGORY_DEPTH_EXCEEDED
        var thirdLevel = await handler.Handle(
            new CreateCategoryRequest(subRes.Data.Id, "كنب زاوية", "Corner Sofas", "corner-sofas", null, "{\"fields\":[]}", 500m, 3000m, false),
            CancellationToken.None);
        Assert.False(thirdLevel.Succeeded);
        Assert.Equal((HttpStatusCode)422, thirdLevel.StatusCode);
        Assert.Equal(ApiErrorCodes.CategoryDepthExceeded, thirdLevel.ErrorCode);

        Assert.Equal(2, await db.AuditLogs.CountAsync(x => x.Action == "CATEGORY_CREATED"));
    }

    [Fact]
    public async Task UpdateCategoryHandler_UpdatesThresholds_PreservesIsActive_AndBlocksDeactivatingWithActiveChildren()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var parentId = Guid.NewGuid();
        var childId = Guid.NewGuid();

        db.Categories.AddRange(
            new Category { Id = parentId, NameAr = "أجهزة", NameEn = "Appliances", Slug = "appliances", IsActive = true, DisplayOrder = 1 },
            new Category { Id = childId, ParentId = parentId, NameAr = "ثلاجات", NameEn = "Refrigerators", Slug = "refrigerators", IsActive = true, DisplayOrder = 1 });
        await db.SaveChangesAsync();

        var handler = new UpdateCategoryHandler(db, new TestCurrentUser(Guid.NewGuid(), "admin@jadded.eg"), clock);

        // Rejects deactivating parent with active children -> 409 CATEGORY_HAS_ACTIVE_CHILDREN
        var deactivateWithChildren = await handler.Handle(
            new UpdateCategoryRequest(parentId, null, "أجهزة", "Appliances", "appliances", null, "{\"fields\":[]}", 0m, 0m, false, false, 1),
            CancellationToken.None);
        Assert.False(deactivateWithChildren.Succeeded);
        Assert.Equal(HttpStatusCode.Conflict, deactivateWithChildren.StatusCode);
        Assert.Equal(ApiErrorCodes.CategoryHasActiveChildren, deactivateWithChildren.ErrorCode);

        // Updates child thresholds and preserves IsActive when omitted (null)
        var updateChild = await handler.Handle(
            new UpdateCategoryRequest(childId, parentId, "ثلاجات", "Refrigerators", "refrigerators", "snowflake", "{\"fields\":[]}", 1500m, 0m, true, null, 2),
            CancellationToken.None);
        Assert.True(updateChild.Succeeded);
        Assert.True(updateChild.Data!.IsActive);
        Assert.Equal(1500m, updateChild.Data.MinAllowedPriceEgp);
        Assert.Equal(0m, updateChild.Data.AutoApproveMaxPriceEgp);
        Assert.True(updateChild.Data.ForceAdminReview);
        Assert.Contains("CATEGORY_UPDATED", await db.AuditLogs.Select(x => x.Action).ToListAsync());
    }

    [Fact]
    public async Task ToggleCategoryStatusHandler_BlocksParentWithActiveChildren_AndSucceedsWhenChildrenInactive()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var parentId = Guid.NewGuid();
        var childId = Guid.NewGuid();

        db.Categories.AddRange(
            new Category { Id = parentId, NameAr = "أجهزة", NameEn = "Appliances", Slug = "appliances", IsActive = true },
            new Category { Id = childId, ParentId = parentId, NameAr = "ثلاجات", NameEn = "Refrigerators", Slug = "refrigerators", IsActive = true });
        await db.SaveChangesAsync();

        var handler = new ToggleCategoryStatusHandler(db, new TestCurrentUser(Guid.NewGuid(), "admin@jadded.eg"), clock);

        // Blocked while child is active
        var blocked = await handler.Handle(new ToggleCategoryStatusRequest(parentId, false), CancellationToken.None);
        Assert.False(blocked.Succeeded);
        Assert.Equal(HttpStatusCode.Conflict, blocked.StatusCode);
        Assert.Equal(ApiErrorCodes.CategoryHasActiveChildren, blocked.ErrorCode);

        // Deactivate child first, then parent succeeds
        var childOff = await handler.Handle(new ToggleCategoryStatusRequest(childId, false), CancellationToken.None);
        Assert.True(childOff.Succeeded);
        Assert.False(childOff.Data!.IsActive);

        var parentOff = await handler.Handle(new ToggleCategoryStatusRequest(parentId, false), CancellationToken.None);
        Assert.True(parentOff.Succeeded);
        Assert.False(parentOff.Data!.IsActive);
        Assert.Equal(2, await db.AuditLogs.CountAsync(x => x.Action == "CATEGORY_STATUS_TOGGLED"));
    }

    [Fact]
    public async Task ListAdminCategoriesPagedHandler_ReturnsChildCountAndParentNames_SortedParentsFirst()
    {
        await using var db = CreateInMemoryDb();
        var parentId = Guid.NewGuid();
        var childId = Guid.NewGuid();

        db.Categories.AddRange(
            new Category { Id = childId, ParentId = parentId, NameAr = "ثلاجات", NameEn = "Refrigerators", Slug = "refrigerators", IsActive = true, DisplayOrder = 1 },
            new Category { Id = parentId, NameAr = "أجهزة", NameEn = "Appliances", Slug = "appliances", IsActive = true, DisplayOrder = 1 });
        await db.SaveChangesAsync();

        var handler = new ListAdminCategoriesPagedHandler(db);
        var res = await handler.Handle(new ListAdminCategoriesPagedRequest(1, 10, null, null, null, null), CancellationToken.None);

        Assert.True(res.Succeeded);
        Assert.Equal(2, res.Data!.Items.Count);
        Assert.Null(res.Data.Items[0].ParentId);
        Assert.Equal("Appliances", res.Data.Items[0].NameEn);
        Assert.Equal(1, res.Data.Items[0].ChildCount);

        Assert.Equal(parentId, res.Data.Items[1].ParentId);
        Assert.Equal("أجهزة", res.Data.Items[1].ParentNameAr);
        Assert.Equal("Appliances", res.Data.Items[1].ParentNameEn);
    }

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"admin-cat-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class TestCurrentUser(Guid id, string email) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => email;
        public Guid? SessionId => null;
    }
}
