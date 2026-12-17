using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Application.Features.Products;
using RadiBoilerplate.Domain.Commons;
using RadiBoilerplate.Persistence.Context;

namespace RadiBoilerplate.Tests.Unit.Products;

public sealed class ProductsHandlerTests
{
    [Fact]
    public async Task CreateListPagedUpdateAndDelete_FullLifecycleSucceeds()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var headers = new TestHeaderAccessor();

        var createHandler = new CreateProductHandler(db, clock);
        var created = await createHandler.Handle(
            new CreateProductRequest("el-test-01", "Pro Monitor", "4K UHD", "Electronics", 599.99m, "USD", 4.8m, 42, true, "New"),
            CancellationToken.None);

        Assert.True(created.Succeeded);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        Assert.Equal("EL-TEST-01", created.Data!.Sku);

        // Duplicate SKU -> 409
        var dup = await createHandler.Handle(
            new CreateProductRequest("EL-TEST-01", "Dup Monitor", null, "Electronics", 100m),
            CancellationToken.None);
        Assert.False(dup.Succeeded);
        Assert.Equal(HttpStatusCode.Conflict, dup.StatusCode);
        Assert.Equal(ApiErrorCodes.ProductDuplicateSku, dup.ErrorCode);

        // Keyset list
        var listHandler = new ListProductsHandler(db, headers);
        var listed = await listHandler.Handle(new ListProductsRequest("Monitor", "Electronics", true, 10, null), CancellationToken.None);
        Assert.True(listed.Succeeded);
        Assert.Single(listed.Data!);

        // Paged list
        var pagedHandler = new ListProductsPagedHandler(db);
        var paged = await pagedHandler.Handle(new ListProductsPagedRequest(1, 10, "Pro", "price", "asc", null), CancellationToken.None);
        Assert.True(paged.Succeeded);
        Assert.Equal(1, paged.Data!.TotalCount);
        Assert.Single(paged.Data.Items);

        // Get by ID
        var getHandler = new GetProductByIdHandler(db);
        var fetched = await getHandler.Handle(new GetProductByIdRequest(created.Data.Id), CancellationToken.None);
        Assert.True(fetched.Succeeded);
        Assert.Equal("Pro Monitor", fetched.Data!.Name);

        // Update
        var updateHandler = new UpdateProductHandler(db, clock);
        var updated = await updateHandler.Handle(
            new UpdateProductRequest(created.Data.Id, "Pro Monitor v2", "Updated", "Workspace", 649.00m, "USD", 4.9m, 50, false, "Hot"),
            CancellationToken.None);
        Assert.True(updated.Succeeded);
        Assert.Equal("Workspace", updated.Data!.Category);
        Assert.False(updated.Data.InStock);

        // Delete
        var deleteHandler = new DeleteProductHandler(db);
        var deleted = await deleteHandler.Handle(new DeleteProductRequest(created.Data.Id), CancellationToken.None);
        Assert.True(deleted.Succeeded);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
    }

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"products-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class TestHeaderAccessor : IRequestHeaderAccessor
    {
        public Dictionary<string, string> ResponseHeaders { get; } = new(StringComparer.OrdinalIgnoreCase);
        public string? GetHeader(string name) => null;
        public void SetResponseHeader(string name, string value) => ResponseHeaders[name] = value;
    }
}
