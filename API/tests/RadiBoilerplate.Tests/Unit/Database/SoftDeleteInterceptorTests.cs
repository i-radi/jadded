using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Domain.Items;
using RadiBoilerplate.Domain.Logging;
using RadiBoilerplate.Persistence.Context;
using RadiBoilerplate.Persistence.Interceptors;

namespace RadiBoilerplate.Tests.Unit.Database;

public sealed class SoftDeleteInterceptorTests
{
    [Fact]
    public async Task Remove_SoftDeletesEntityAndStampsActorAndTime()
    {
        var actorId = Guid.NewGuid();
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateDb(clock, actorId);

        var item = new SampleItem
        {
            Id = Guid.NewGuid(),
            Code = "ITEM-01",
            Name = "Sample",
            Status = SampleItemStatuses.Active,
            CreatedAt = clock.GetUtcNow().UtcDateTime,
            UpdatedAt = clock.GetUtcNow().UtcDateTime,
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
    }

    [Fact]
    public async Task AppendOnlyEntity_ThrowsOnUpdate()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateDb(clock, Guid.NewGuid());

        var log = new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = Guid.NewGuid(),
            Action = "item.create",
            CreatedAt = clock.GetUtcNow().UtcDateTime,
            UpdatedAt = clock.GetUtcNow().UtcDateTime,
        };
        db.AuditLogs.Add(log);
        await db.SaveChangesAsync();

        log.Action = "tampered";
        await Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync());
    }

    private static ApplicationDBContext CreateDb(TimeProvider clock, Guid actorId)
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"soft-delete-{Guid.NewGuid():N}")
            .AddInterceptors(
                new AuditableEntityInterceptor(clock, new HttpContextAccessor()),
                new SoftDeleteInterceptor(clock, new FixedActorContext(actorId)))
            .Options;

        return new ApplicationDBContext(options);
    }

    private sealed class FixedActorContext(Guid actorId) : IActorContext
    {
        public Guid? ActorId() => actorId;
    }
}
