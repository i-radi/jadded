using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Sentry;
using Sentry.AspNetCore;
using Sentry.Extensibility;
using Sentry.Protocol.Envelopes;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Features.Jobs;
using Jadded.Tests.Unit.Auth;

namespace Jadded.Tests.Unit.Observability;

public sealed class SentryTests
{
    private const string Secret = "0123456789abcdef0123456789abcdef";

    [Theory]
    [InlineData("someone@example.com failed", "[filtered] failed")]
    [InlineData("call 01012345678 now", "call [filtered] now")]
    [InlineData("phone +201212345678", "phone [filtered]")]
    [InlineData("phone ٠١٠١٢٣٤٥٦٧٨", "phone [filtered]")]
    [InlineData("jwt eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl end", "jwt [filtered] end")]
    [InlineData("token=abc123&x", "token=[filtered]&x")]
    [InlineData("password=Secret1! tail", "password=[filtered] tail")]
    [InlineData("code=123456", "code=[filtered]")]
    [InlineData("GET https://api.test/a/b?phone=1&token=2 done", "GET https://api.test/a/b done")]
    [InlineData("Key (phone_number)=(+201012345678) already exists.", "Key (phone_number)=([filtered]) already exists.")]
    [InlineData("Failing row contains (1, Ahmed, x).", "Failing row contains ([filtered]).")]
    public void Text_RemovesPersonalData(string input, string expected) =>
        Assert.Equal(expected, SentryScrubbing.Text(input));

    [Theory]
    [InlineData("Listing 7f3b2c1e-0101-4a1b-9c3d-012345678901 not found")]
    [InlineData("Failed after 12345678901234 ticks")]
    public void Text_LeavesIdentifiersAlone(string input) => Assert.Equal(input, SentryScrubbing.Text(input));

    [Fact]
    public void Scrub_KeepsOnlyTheUserId_AndDropsSensitiveRequestParts()
    {
        var sentryEvent = new SentryEvent { Message = new SentryMessage { Message = "hi {Email}", Formatted = "hi a@b.co" } };
        sentryEvent.User = new SentryUser { Id = "42", Email = "a@b.co", IpAddress = "10.0.0.1", Username = "Ahmed" };
        sentryEvent.Request.Data = "body";
        sentryEvent.Request.Cookies = "s=1";
        sentryEvent.Request.QueryString = "?code=1";
        sentryEvent.Request.Url = "https://api.test/x?code=1";
        sentryEvent.Request.Headers["Authorization"] = "Bearer x";
        sentryEvent.Request.Headers["x-jobs-secret"] = Secret;
        sentryEvent.Request.Headers["X-Client-IP"] = "1.2.3.4";
        sentryEvent.Request.Headers["Accept"] = "application/json";
        sentryEvent.SetExtra("Email", "a@b.co");

        var result = SentryScrubbing.Scrub(sentryEvent)!;

        Assert.Equal("42", result.User.Id);
        Assert.Null(result.User.Email);
        Assert.Null(result.User.IpAddress);
        Assert.Null(result.User.Username);
        Assert.Null(result.Request.Data);
        Assert.Null(result.Request.Cookies);
        Assert.Null(result.Request.QueryString);
        Assert.Equal("https://api.test/x", result.Request.Url);
        Assert.Equal(["Accept"], result.Request.Headers.Keys);
        Assert.Equal("hi [filtered]", result.Message!.Formatted);
        Assert.Null(result.Message.Message);
        Assert.Equal("[filtered]", result.Extra["Email"]);
    }

    [Fact]
    public void Scrub_DropsExpectedClientErrors_AndEntityFrameworkLogs()
    {
        Assert.Null(SentryScrubbing.Scrub(new SentryEvent(new NotFoundException("LISTING_NOT_FOUND"))));
        Assert.Null(SentryScrubbing.Scrub(new SentryEvent { Logger = "Microsoft.EntityFrameworkCore.Update" }));
        Assert.NotNull(SentryScrubbing.Scrub(new SentryEvent(new InvalidOperationException("boom"))));
    }

    [Fact]
    public void Scrub_Breadcrumbs_AreScrubbedOrDropped()
    {
        var crumb = SentryScrubbing.Scrub(new Breadcrumb("sent to a@b.co", "default", new Dictionary<string, string> { ["url"] = "/x?token=1" }))!;

        Assert.Equal("sent to [filtered]", crumb.Message);
        Assert.Equal("/x", crumb.Data!["url"]);
        Assert.Null(SentryScrubbing.Scrub(new Breadcrumb("WhatsApp is not configured: verification code for UserId=1 is 123456", "default")));
    }

    [Theory]
    [InlineData(null, false)]
    [InlineData("", false)]
    [InlineData("not-a-dsn", false)]
    [InlineData("https://ingest.example/1", false)]
    [InlineData("https://key@ingest.example", false)]
    [InlineData("https://key@ingest.example/1", true)]
    public void IsUsableDsn_AcceptsOnlyACompleteDsn(string? dsn, bool usable) =>
        Assert.Equal(usable, SentryScrubbing.IsUsableDsn(dsn));

    [Theory]
    [InlineData("")]
    [InlineData("garbage")]
    public async Task Api_StartsWithoutAUsableDsn(string dsn)
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        await using var configured = factory.WithWebHostBuilder(builder => builder.UseSetting("Sentry:Dsn", dsn));
        using var client = configured.CreateClient();

        using var response = await client.GetAsync("/health/live");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Api_SendsOneScrubbedEventForAnUnhandled500_AndNoneForA4xx()
    {
        var transport = new RecordingTransport();
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        await using var configured = factory.WithWebHostBuilder(builder =>
        {
            // UseSetting is visible while Program reads the configuration.
            builder.UseSetting("Sentry:Dsn", "https://key@127.0.0.1/1");
            builder.UseSetting("Sentry:Release", "abc123");
            builder.UseSetting("Jobs:TriggerSecret", Secret);
            builder.ConfigureServices(services =>
            {
                services.Configure<SentryAspNetCoreOptions>(options => options.Transport = transport);
                services.RemoveAll<IScheduledJobRunner>();
                services.AddSingleton<IScheduledJobRunner, ThrowingRunner>();
            });
        });
        using var client = configured.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });

        using var unauthorized = await client.GetAsync("/api/auth/me");
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/internal/jobs/run?token=abc");
        request.Headers.Add("X-Jobs-Secret", Secret);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", "abc");
        using var error = await client.SendAsync(request);
        await configured.Services.GetRequiredService<IHub>().FlushAsync(TimeSpan.FromSeconds(10));

        Assert.Equal(HttpStatusCode.InternalServerError, error.StatusCode);
        // The SDK is process-wide and also reports unobserved task errors left by other tests; look at ours only.
        var sent = Assert.Single(transport.Events, e => e.GetRawText().Contains("boom for", StringComparison.Ordinal));
        Assert.Equal("abc123", sent.GetProperty("release").GetString());
        Assert.False(string.IsNullOrEmpty(sent.GetProperty("tags").GetProperty("requestId").GetString()));
        Assert.Equal("api/internal/jobs/run", sent.GetProperty("tags").GetProperty("route").GetString());
        var raw = sent.GetRawText();
        Assert.Contains("boom for [filtered]", raw, StringComparison.Ordinal);
        Assert.DoesNotContain("someone@example.com", raw, StringComparison.Ordinal);
        Assert.DoesNotContain(Secret, raw, StringComparison.Ordinal);
        Assert.DoesNotContain("Bearer abc", raw, StringComparison.Ordinal);
        Assert.DoesNotContain("token=abc", raw, StringComparison.Ordinal);
        Assert.DoesNotContain(transport.Events, e => e.GetRawText().Contains("/api/auth/me", StringComparison.Ordinal));
    }

    private sealed class ThrowingRunner : IScheduledJobRunner
    {
        public Task<IReadOnlyList<ScheduledJobResult>> RunAllAsync(CancellationToken cancellationToken) =>
            throw new InvalidOperationException("boom for someone@example.com");
    }

    /// <summary>Keeps the event items exactly as they would leave the process.</summary>
    private sealed class RecordingTransport : ITransport
    {
        public System.Collections.Concurrent.ConcurrentQueue<JsonElement> Events { get; } = new();

        public async Task SendEnvelopeAsync(Envelope envelope, CancellationToken cancellationToken = default)
        {
            using var stream = new MemoryStream();
            await envelope.SerializeAsync(stream, null, cancellationToken);

            // An envelope is one header line, then a header line and a payload line per item.
            var lines = Encoding.UTF8.GetString(stream.ToArray()).Split('\n');
            for (var i = 1; i + 1 < lines.Length; i += 2)
            {
                if (lines[i].Contains("\"type\":\"event\"", StringComparison.Ordinal))
                {
                    using var payload = JsonDocument.Parse(lines[i + 1]);
                    Events.Enqueue(payload.RootElement.Clone());
                }
            }
        }
    }
}
