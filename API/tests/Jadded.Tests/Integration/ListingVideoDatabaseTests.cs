using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Listings;

namespace Jadded.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class ListingVideoDatabaseTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    [PostgresFact]
    public async Task OneCurrentVideoPerListing_AndThePurgeQueryRuns()
    {
        using var client = fixture.Factory.CreateClient();
        Assert.True(await fixture.Database.ScalarAsync<int>("SELECT count(*)::int FROM public.categories WHERE allows_video") > 0);

        await using var scope = fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();
        var listingId = Guid.NewGuid();
        ListingVideo Video(Guid? attachedTo, DateTime createdAt) => new()
        {
            Id = Guid.NewGuid(), OwnerId = Guid.NewGuid(), ListingId = attachedTo, StorageKey = $"videos/it/{Guid.NewGuid():N}.mp4",
            SizeBytes = 10, DurationSeconds = 9.5m, CreatedAt = createdAt, UpdatedAt = createdAt,
        };

        db.ListingVideos.Add(Video(listingId, DateTime.UtcNow));
        await db.SaveChangesAsync();
        Assert.NotNull(await fixture.Database.ViolationAsync(
            "INSERT INTO public.listing_videos (id, owner_id, listing_id, storage_key, content_type, duration_seconds) VALUES (gen_random_uuid(), gen_random_uuid(), $1, 'videos/it/second.mp4', 'video/mp4', 5)",
            listingId));

        var abandoned = Video(null, DateTime.UtcNow.AddDays(-2));
        db.ListingVideos.Add(abandoned);
        await db.SaveChangesAsync();
        await fixture.Database.ExecuteAsync("UPDATE public.listing_videos SET created_at = now() - interval '2 days' WHERE id = $1", abandoned.Id);

        Assert.Equal(1, await scope.ServiceProvider.GetRequiredService<VideoPurgeProcessor>().RunAsync(CancellationToken.None));
    }
}
