using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Jadded.Api.Http;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Listings;
using Jadded.Tests.Unit.Auth;

namespace Jadded.Tests.Unit.Video;

public sealed class VideoHttpTests
{
    [Fact]
    public async Task UploadThenPlayback_WithRanges_AndTheGateRefusals()
    {
        var root = Directory.CreateTempSubdirectory("jadded-video-test-");
        using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureAppConfiguration((_, config) =>
            config.AddInMemoryCollection(new Dictionary<string, string?> { ["FileStorage:LocalRoot"] = root.FullName })));
        using var client = app.CreateClient();

        try
        {
            using var login = await client.PostAsJsonAsync("/api/auth/login", new { email = "admin@jadded.eg", password = "Admin@123456" });
            var session = JsonElement.Parse(await login.Content.ReadAsStringAsync()).GetProperty("data");
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.GetProperty("accessToken").GetString());
            var userId = session.GetProperty("user").GetProperty("id").GetGuid();

            var file = VideoFiles.Mp4();
            using var uploaded = await client.PostAsync("/api/listings/media/video", Form(file));
            var body = await uploaded.Content.ReadAsStringAsync();
            Assert.True(uploaded.StatusCode == HttpStatusCode.Created, body);
            var videoId = JsonElement.Parse(body).GetProperty("data").GetProperty("videoId").GetGuid();

            Guid listingId;
            await using (var scope = app.Services.CreateAsyncScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();
                var listing = new Listing
                {
                    Id = Guid.NewGuid(), SellerId = userId, CategoryId = Guid.NewGuid(), GovernorateId = Guid.NewGuid(),
                    DistrictId = Guid.NewGuid(), Title = "Washer", Description = "A washer", Status = ListingStatuses.Draft,
                };
                db.Listings.Add(listing);
                db.ListingVideos.Single(v => v.Id == videoId).ListingId = listing.Id;
                await db.SaveChangesAsync();
                listingId = listing.Id;
            }

            using var link = await client.GetAsync(new Uri($"/api/listings/{listingId}/video", UriKind.Relative));
            var url = JsonElement.Parse(await link.Content.ReadAsStringAsync()).GetProperty("data").GetProperty("url").GetString()!;
            Assert.Equal("no-store, private", link.Headers.CacheControl!.ToString());

            // A video element sends no token: the signature is the permission.
            client.DefaultRequestHeaders.Authorization = null;
            using var ranged = new HttpRequestMessage(HttpMethod.Get, url);
            ranged.Headers.Range = new RangeHeaderValue(4, 7);
            using var part = await client.SendAsync(ranged);
            Assert.Equal(HttpStatusCode.PartialContent, part.StatusCode);
            Assert.Equal("video/mp4", part.Content.Headers.ContentType!.MediaType);
            Assert.Equal("ftyp"u8.ToArray(), await part.Content.ReadAsByteArrayAsync());

            using var forged = await client.GetAsync(new Uri(url + "0", UriKind.Relative));
            Assert.Equal(HttpStatusCode.NotFound, forged.StatusCode);
            using var hidden = await client.GetAsync(new Uri($"/api/listings/{listingId}/video", UriKind.Relative));
            Assert.Equal(HttpStatusCode.NotFound, hidden.StatusCode);

            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.GetProperty("accessToken").GetString());
            var slots = app.Services.GetRequiredService<VideoUploadSlots>();
            Assert.True(slots.TryEnter());
            Assert.True(slots.TryEnter());
            using var busy = await client.PostAsync("/api/listings/media/video", Form(file));
            Assert.Equal(HttpStatusCode.ServiceUnavailable, busy.StatusCode);
            Assert.Contains("VIDEO_UPLOAD_BUSY", await busy.Content.ReadAsStringAsync(), StringComparison.Ordinal);
            slots.Leave();
            slots.Leave();

            using var huge = await client.PostAsync("/api/listings/media/video", Form(new byte[VideoUploadGateAttribute.MaxRequestBytes]));
            Assert.Equal(HttpStatusCode.RequestEntityTooLarge, huge.StatusCode);
            Assert.Contains("VIDEO_TOO_LARGE", await huge.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        }
        finally
        {
            root.Delete(recursive: true);
        }
    }

    private static MultipartFormDataContent Form(byte[] file) => new() { { new ByteArrayContent(file), "file", "clip.mp4" } };
}
