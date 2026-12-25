using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Jobs;
using Jadded.Domain.Listings;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Http;

/// <summary>STORY-048: POST /api/internal/jobs/run with Jobs:Enabled=false.</summary>
public sealed class JobTriggerEndpointTests
{
    private const string Secret = "test-trigger-secret-0123456789abcdef";

    [Theory]
    [InlineData("")]
    [InlineData("short-secret")]
    public async Task Run_Returns404_WhenTheSecretIsMissingOrTooShort(string configured)
    {
        using var factory = new JobsApiFactory(configured);
        var response = await PostAsync(factory.CreateClient(), configured);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("wrong")]
    [InlineData(Secret + "x")]
    public async Task Run_Returns401_ForAMissingOrWrongHeader(string? header)
    {
        using var factory = new JobsApiFactory(Secret);
        var response = await PostAsync(factory.CreateClient(), header);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Run_RunsEveryJob_AndRepeatingItChangesNothingMore()
    {
        using var factory = new JobsApiFactory(Secret);
        var client = factory.CreateClient();
        var now = DateTime.UtcNow;
        var due = Guid.NewGuid();
        var soon = Guid.NewGuid();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDBContext>();
            db.Listings.Add(new Listing { Id = due, Title = "Due", Status = ListingStatuses.Approved, ExpiresAt = now.AddMinutes(-1) });
            db.Listings.Add(new Listing { Id = soon, Title = "Soon", Status = ListingStatuses.Approved, ExpiresAt = now.AddDays(2) });
            await db.SaveChangesAsync();
        }

        var first = await RunAsync(client);
        var stamped = await ReadAsync(factory, soon);
        var second = await RunAsync(client);

        Assert.Equal(
            ["listing-expiration", "subscription-lifecycle", "operation-lock-cleanup", "idempotency-cleanup", "housekeeping-purge", "video-purge", "file-purge", "pending-work-digest", "thumbnail-backfill"],
            first.Select(x => x.Job));
        // The relational purge is not available on the in-memory provider.
        Assert.All(first.Where(x => x.Job != "housekeeping-purge"), x => Assert.True(x.Succeeded, x.Job));
        Assert.Equal(first, second);

        Assert.Equal(ListingStatuses.Expired, (await ReadAsync(factory, due)).Status);
        Assert.NotNull(stamped.ExpiryReminderSentAt);
        Assert.Equal(stamped.ExpiryReminderSentAt, (await ReadAsync(factory, soon)).ExpiryReminderSentAt);

        using var check = factory.Services.CreateScope();
        var saved = check.ServiceProvider.GetRequiredService<ApplicationDBContext>();
        Assert.Equal(1, await saved.AuditLogs.CountAsync(x => x.Action == "LISTING_EXPIRED"));
        Assert.Equal(2, await saved.JobHealthLogs.CountAsync(x => x.Source == "listing-expiration" && x.IsHealthy));
    }

    [Fact]
    public async Task Run_Returns500WithoutDetails_WhenAJobFails_AfterRunningTheRest()
    {
        var runner = new FailingRunner();
        using var factory = new JobsApiFactory(Secret);
        using var failing = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<IScheduledJobRunner>();
            services.AddSingleton<IScheduledJobRunner>(runner);
        }));

        var response = await PostAsync(failing.CreateClient(), Secret);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        var raw = await response.Content.ReadAsStringAsync();
        using var body = JsonDocument.Parse(raw);
        Assert.False(body.RootElement.GetProperty("success").GetBoolean());
        Assert.Equal("INTERNAL_ERROR", body.RootElement.GetProperty("error").GetProperty("code").GetString());
        Assert.DoesNotContain("secret-job-name", raw, StringComparison.Ordinal);
    }

    private sealed class FailingRunner : IScheduledJobRunner
    {
        public Task<IReadOnlyList<ScheduledJobResult>> RunAllAsync(CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<ScheduledJobResult>>(
                [new ScheduledJobResult("secret-job-name", false), new ScheduledJobResult("other", true)]);
    }

    private static async Task<Listing> ReadAsync(JobsApiFactory factory, Guid id)
    {
        using var scope = factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<ApplicationDBContext>().Listings.AsNoTracking().SingleAsync(x => x.Id == id);
    }

    private static Task<HttpResponseMessage> PostAsync(HttpClient client, string? header)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/internal/jobs/run");
        if (header is not null)
        {
            request.Headers.Add("X-Jobs-Secret", header);
        }

        return client.SendAsync(request);
    }

    private static async Task<List<(string Job, bool Succeeded)>> RunAsync(HttpClient client)
    {
        var response = await PostAsync(client, Secret);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return body.RootElement.GetProperty("data").GetProperty("ran").EnumerateArray()
            .Select(x => (x.GetProperty("job").GetString()!, x.GetProperty("succeeded").GetBoolean()))
            .ToList();
    }

    private sealed class JobsApiFactory(string secret) : WebApplicationFactory<Program>
    {
        private readonly string _dbName = $"jadded-http-jobs-{Guid.NewGuid():N}";

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Development");
            builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Database"] = "",
                ["Migrations:Enabled"] = "false",
                ["Jobs:Enabled"] = "false",
                ["Jobs:TriggerSecret"] = secret,
                ["TestTools:Enabled"] = "false",
                ["BootstrapAdmin:Email"] = "",
                ["Secrets:EncryptionKey"] = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
            }));

            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<ApplicationDBContext>>();
                services.RemoveAll<ApplicationDBContext>();
                services.RemoveAll<IApplicationDBContext>();
                services.RemoveAll<NpgsqlDataSource>();

                services.AddDbContextPool<ApplicationDBContext>(options => options.UseInMemoryDatabase(_dbName));
                services.AddScoped<IApplicationDBContext>(sp => sp.GetRequiredService<ApplicationDBContext>());
            });
        }
    }
}
