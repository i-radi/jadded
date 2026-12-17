using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Domain.Items;
using Jadded.Domain.Logging;
using Jadded.Persistence.Context;
using Jadded.Persistence.Interceptors;

namespace Jadded.Tests.Unit.Database;

public sealed class SoftDeleteInterceptorTests
{
    [Fact]
    public async Task Remove_SoftDeletesEntityAndStampsActorAndTime()
    {
        var actorId = Guid.NewGuid();
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateDb(clock, new FixedActorContext(actorId));

        var item = new SampleItem
        {
            Id = Guid.NewGuid(),
            Code = "ITEM-01",
            Name = "Sample",
            Status = SampleItemStatuses.Active,
        };
        db.SampleItems.Add(item);
        await db.SaveChangesAsync();

        db.SampleItems.Remove(item);
        await db.SaveChangesAsync();

        var liveCount = await db.SampleItems.CountAsync();
        var stored = await db.SampleItems.IgnoreQueryFilters().SingleAsync(x => x.Id == item.Id);

        Assert.Equal(0, liveCount);
        Assert.True(stored.IsDeleted);
        Assert.Equal(actorId, stored.DeletedBy);
        Assert.Equal(clock.GetUtcNow().UtcDateTime, stored.DeletedAt);
        Assert.Equal(actorId, stored.UpdatedBy);
        Assert.Equal(clock.GetUtcNow().UtcDateTime, stored.UpdatedAt);
    }

    [Fact]
    public async Task AppendOnlyEntity_ThrowsOnUpdate()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateDb(clock, new FixedActorContext(Guid.NewGuid()));

        var log = new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = Guid.NewGuid(),
            Action = "item.create",
        };
        db.AuditLogs.Add(log);
        await db.SaveChangesAsync();

        log.Action = "tampered";
        await Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync());
    }

    [Fact]
    public async Task LoggedInUser_CreateUpdateSoftDelete_StampsAllSixAuditColumnsAutomatically()
    {
        var dbName = $"audit-lifecycle-{Guid.NewGuid():N}";
        var userA = Guid.NewGuid();
        var userB = Guid.NewGuid();
        var userC = Guid.NewGuid();

        var t1 = new DateTimeOffset(2026, 6, 15, 10, 0, 0, TimeSpan.Zero);
        var clock = new FakeTimeProvider(t1);
        var currentUser = new MutableCurrentUser(userA);
        var httpContextAccessor = CreateHttpContextAccessor(currentUser);
        var actorContext = new ActorContext(httpContextAccessor);

        var itemId = Guid.NewGuid();

        // 1. Create as User A at T1
        await using (var db1 = CreateDb(clock, actorContext, dbName))
        {
            db1.SampleItems.Add(new SampleItem
            {
                Id = itemId,
                Code = "ITEM-AUTO-01",
                Name = "Original Name",
                Status = SampleItemStatuses.Active,
            });
            await db1.SaveChangesAsync();
        }

        await using (var verify1 = CreateDb(clock, actorContext, dbName))
        {
            var created = await verify1.SampleItems.SingleAsync(x => x.Id == itemId);
            Assert.Equal(t1.UtcDateTime, created.CreatedAt);
            Assert.Equal(userA, created.CreatedBy);
            Assert.Equal(t1.UtcDateTime, created.UpdatedAt);
            Assert.Equal(userA, created.UpdatedBy);
            Assert.False(created.IsDeleted);
            Assert.Null(created.DeletedAt);
            Assert.Null(created.DeletedBy);
        }

        // 2. Update as User B at T2 (attempting to overwrite CreatedAt/CreatedBy must be ignored)
        clock.Advance(TimeSpan.FromHours(2));
        var t2 = clock.GetUtcNow();
        currentUser.UserIdValue = userB;

        await using (var db2 = CreateDb(clock, actorContext, dbName))
        {
            var item = await db2.SampleItems.SingleAsync(x => x.Id == itemId);
            item.Name = "Updated Name";
            item.CreatedAt = t2.UtcDateTime;
            item.CreatedBy = userB;
            await db2.SaveChangesAsync();
        }

        await using (var verify2 = CreateDb(clock, actorContext, dbName))
        {
            var updated = await verify2.SampleItems.SingleAsync(x => x.Id == itemId);
            Assert.Equal("Updated Name", updated.Name);
            Assert.Equal(t1.UtcDateTime, updated.CreatedAt);
            Assert.Equal(userA, updated.CreatedBy);
            Assert.Equal(t2.UtcDateTime, updated.UpdatedAt);
            Assert.Equal(userB, updated.UpdatedBy);
            Assert.False(updated.IsDeleted);
        }

        // 3. Soft-delete via Remove() as User C at T3
        clock.Advance(TimeSpan.FromHours(3));
        var t3 = clock.GetUtcNow();
        currentUser.UserIdValue = userC;

        await using (var db3 = CreateDb(clock, actorContext, dbName))
        {
            var item = await db3.SampleItems.SingleAsync(x => x.Id == itemId);
            db3.SampleItems.Remove(item);
            await db3.SaveChangesAsync();
        }

        await using (var verify3 = CreateDb(clock, actorContext, dbName))
        {
            Assert.Equal(0, await verify3.SampleItems.CountAsync());
            var deleted = await verify3.SampleItems.IgnoreQueryFilters().SingleAsync(x => x.Id == itemId);
            Assert.True(deleted.IsDeleted);
            Assert.Equal(t3.UtcDateTime, deleted.DeletedAt);
            Assert.Equal(userC, deleted.DeletedBy);
            Assert.Equal(t3.UtcDateTime, deleted.UpdatedAt);
            Assert.Equal(userC, deleted.UpdatedBy);
            Assert.Equal(t1.UtcDateTime, deleted.CreatedAt);
            Assert.Equal(userA, deleted.CreatedBy);
        }
    }

    [Fact]
    public async Task SystemActorScope_BackgroundJob_StampsCreatedUpdatedAndDeletedBy()
    {
        var dbName = $"audit-job-{Guid.NewGuid():N}";
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var actorContext = new ActorContext(new HttpContextAccessor());
        var expectedJobActor = SystemActors.For("cleanup-job");
        var itemId = Guid.NewGuid();

        using var _ = SystemActorScope.Begin("cleanup-job");

        await using (var db = CreateDb(clock, actorContext, dbName))
        {
            var item = new SampleItem
            {
                Id = itemId,
                Code = "ITEM-JOB-01",
                Name = "Job Item",
                Status = SampleItemStatuses.Active,
            };
            db.SampleItems.Add(item);
            await db.SaveChangesAsync();

            clock.Advance(TimeSpan.FromMinutes(10));
            item.Name = "Job Item Updated";
            await db.SaveChangesAsync();

            clock.Advance(TimeSpan.FromMinutes(10));
            db.SampleItems.Remove(item);
            await db.SaveChangesAsync();
        }

        await using var verify = CreateDb(clock, actorContext, dbName);
        var stored = await verify.SampleItems.IgnoreQueryFilters().SingleAsync(x => x.Id == itemId);
        Assert.Equal(expectedJobActor, stored.CreatedBy);
        Assert.Equal(expectedJobActor, stored.UpdatedBy);
        Assert.Equal(expectedJobActor, stored.DeletedBy);
        Assert.True(stored.IsDeleted);
    }

    private static ApplicationDBContext CreateDb(TimeProvider clock, IActorContext actorContext, string? dbName = null)
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase(dbName ?? $"soft-delete-{Guid.NewGuid():N}")
            .AddInterceptors(
                new SoftDeleteInterceptor(clock, actorContext),
                new AuditableEntityInterceptor(clock, actorContext))
            .Options;

        return new ApplicationDBContext(options);
    }

    private static HttpContextAccessor CreateHttpContextAccessor(ICurrentUser currentUser)
    {
        var services = new ServiceCollection();
        services.AddSingleton(currentUser);
        var provider = services.BuildServiceProvider();

        return new HttpContextAccessor
        {
            HttpContext = new DefaultHttpContext { RequestServices = provider },
        };
    }

    private sealed class FixedActorContext(Guid actorId) : IActorContext
    {
        public Guid? ActorId() => actorId;
    }

    private sealed class MutableCurrentUser(Guid userId) : ICurrentUser
    {
        public Guid UserIdValue { get; set; } = userId;
        public Guid Id => UserIdValue;
        public string Email => "user@jadded.eg";
        public Guid? SessionId => null;
    }
}
