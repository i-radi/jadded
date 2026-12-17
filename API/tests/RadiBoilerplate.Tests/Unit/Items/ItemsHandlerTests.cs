using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Application.Features.Items;
using RadiBoilerplate.Domain.Commons;
using RadiBoilerplate.Persistence.Context;

namespace RadiBoilerplate.Tests.Unit.Items;

public sealed class ItemsHandlerTests
{
    [Fact]
    public async Task CreateListUpdateAndDelete_FullLifecycleSucceeds()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var user = new TestCurrentUser(Guid.NewGuid(), "dev@example.com");
        var headers = new TestHeaderAccessor();

        var createHandler = new CreateItemHandler(db, user, clock);
        var created = await createHandler.Handle(new CreateItemRequest("sku-001", "Starter Widget", "Desc"), CancellationToken.None);

        Assert.True(created.Succeeded);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        Assert.Equal("SKU-001", created.Data!.Code);

        var duplicate = await createHandler.Handle(new CreateItemRequest("sku-001", "Dup", null), CancellationToken.None);
        Assert.False(duplicate.Succeeded);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
        Assert.Equal(ApiErrorCodes.ItemDuplicateCode, duplicate.ErrorCode);

        var listHandler = new ListItemsHandler(db, headers);
        var listed = await listHandler.Handle(new ListItemsRequest("widget", null, 10, null), CancellationToken.None);
        Assert.True(listed.Succeeded);
        Assert.Single(listed.Data!);

        var updateHandler = new UpdateItemHandler(db, clock);
        var updated = await updateHandler.Handle(new UpdateItemRequest(created.Data.Id, "Updated Widget", "New", "archived"), CancellationToken.None);
        Assert.True(updated.Succeeded);
        Assert.Equal("archived", updated.Data!.Status);

        var deleteHandler = new DeleteItemHandler(db);
        var deleted = await deleteHandler.Handle(new DeleteItemRequest(created.Data.Id), CancellationToken.None);
        Assert.True(deleted.Succeeded);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
    }

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"items-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class TestCurrentUser(Guid id, string email) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => email;
        public Guid? SessionId => null;
    }

    private sealed class TestHeaderAccessor : IRequestHeaderAccessor
    {
        public Dictionary<string, string> ResponseHeaders { get; } = new(StringComparer.OrdinalIgnoreCase);
        public string? GetHeader(string name) => null;
        public void SetResponseHeader(string name, string value) => ResponseHeaders[name] = value;
    }
}
