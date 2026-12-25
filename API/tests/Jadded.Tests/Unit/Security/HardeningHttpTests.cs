using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;
using Npgsql;
using Jadded.Api.Http;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Jobs;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Auth;

namespace Jadded.Tests.Unit.Security;

public sealed class HardeningHttpTests
{
    private const string Secret = "0123456789abcdef0123456789abcdef";

    [Theory]
    [InlineData("https://jadded.eg", true)]
    [InlineData("https://www.jadded.eg:8443", true)]
    [InlineData("http://jadded.eg", false)]
    [InlineData("https://jadded.eg/", false)]
    [InlineData("https://jadded.eg/app", false)]
    [InlineData("https://jadded.eg?x=1", false)]
    [InlineData("https://user@jadded.eg", false)]
    [InlineData("https://*.jadded.eg", false)]
    [InlineData("*", false)]
    [InlineData("jadded.eg", false)]
    [InlineData("", false)]
    public void Cors_ProductionOriginRule(string origin, bool valid) =>
        Assert.Equal(valid, CorsSetup.IsProductionOrigin(origin));

    [Theory]
    [InlineData(null)]
    [InlineData("*")]
    [InlineData("http://jadded.eg")]
    public void Cors_ProductionRefusesToStart_WithoutValidOrigins(string? origin)
    {
        using var factory = new ProductionFactory(origin);

        var error = Assert.ThrowsAny<Exception>(() => factory.CreateClient());

        Assert.Contains("Cors:AllowedOrigins", error.ToString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Cors_ProductionAllowsOnlyTheListedOrigin_AndExposesRetryAfter()
    {
        await using var factory = new ProductionFactory("https://jadded.eg");
        using var client = factory.CreateClient();

        using var allowed = new HttpRequestMessage(HttpMethod.Get, "/health/live");
        allowed.Headers.Add("Origin", "https://jadded.eg");
        using var allowedResponse = await client.SendAsync(allowed);
        using var other = new HttpRequestMessage(HttpMethod.Get, "/health/live");
        other.Headers.Add("Origin", "https://evil.example");
        using var otherResponse = await client.SendAsync(other);

        Assert.Equal("https://jadded.eg", Assert.Single(allowedResponse.Headers.GetValues("Access-Control-Allow-Origin")));
        Assert.Contains(
            "Retry-After",
            string.Join(',', allowedResponse.Headers.GetValues("Access-Control-Expose-Headers")),
            StringComparison.Ordinal);
        Assert.False(otherResponse.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task SecurityHeaders_AreOnSuccessUnauthorizedAndErrorResponses()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        await using var failing = factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Jobs:TriggerSecret", Secret);
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<IScheduledJobRunner>();
                services.AddSingleton<IScheduledJobRunner, ThrowingRunner>();
            });
        });
        using var client = failing.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });

        using var ok = await client.GetAsync("/health/live");
        using var unauthorized = await client.GetAsync("/api/auth/me");
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/internal/jobs/run");
        request.Headers.Add("X-Jobs-Secret", Secret);
        using var error = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, unauthorized.StatusCode);
        Assert.Equal(HttpStatusCode.InternalServerError, error.StatusCode);
        foreach (var response in new[] { ok, unauthorized, error })
        {
            Assert.Equal("nosniff", Assert.Single(response.Headers.GetValues("X-Content-Type-Options")));
            Assert.Equal("DENY", Assert.Single(response.Headers.GetValues("X-Frame-Options")));
            Assert.Equal("no-referrer", Assert.Single(response.Headers.GetValues("Referrer-Policy")));
            Assert.Equal(SecurityHeadersMiddleware.ContentSecurityPolicy, Assert.Single(response.Headers.GetValues("Content-Security-Policy")));
            Assert.Equal(SecurityHeadersMiddleware.StrictTransportSecurity, Assert.Single(response.Headers.GetValues("Strict-Transport-Security")));
        }

        using var plain = factory.CreateClient();
        using var insecure = await plain.GetAsync("/health/live");
        Assert.False(insecure.Headers.Contains("Strict-Transport-Security"));
    }

    [Theory]
    [InlineData(Secret, "198.51.100.20", "198.51.100.20")]
    [InlineData(Secret, "2001:db8::1", "2001:db8::1")]
    [InlineData(Secret, "1", "10.0.0.1")]
    [InlineData(Secret, "not-an-ip", "10.0.0.1")]
    [InlineData("wrong-secret-wrong-secret-wrong-secret", "198.51.100.20", "10.0.0.1")]
    [InlineData(null, "198.51.100.20", "10.0.0.1")]
    public async Task ClientIp_IsBelievedOnlyWithTheSecret_AndTheHeadersAreRemoved(string? sent, string forwarded, string expected)
    {
        var context = new DefaultHttpContext();
        context.Connection.RemoteIpAddress = IPAddress.Parse("10.0.0.1");
        context.Request.Headers[ForwardedClientIpMiddleware.ClientIpHeader] = forwarded;
        if (sent is not null)
        {
            context.Request.Headers[ForwardedClientIpMiddleware.SecretHeader] = sent;
        }

        var middleware = new ForwardedClientIpMiddleware(_ => Task.CompletedTask, Options.Create(new BffOptions { ClientIpSecret = Secret }));
        await middleware.InvokeAsync(context);

        Assert.Equal(expected, context.Connection.RemoteIpAddress!.ToString());
        Assert.Empty(context.Request.Headers);
    }

    [Theory]
    [InlineData("")]
    [InlineData("short")]
    public async Task ClientIp_IsOffWithoutALongSecret(string secret)
    {
        var context = new DefaultHttpContext();
        context.Request.Headers[ForwardedClientIpMiddleware.ClientIpHeader] = "198.51.100.20";
        context.Request.Headers[ForwardedClientIpMiddleware.SecretHeader] = secret;

        var middleware = new ForwardedClientIpMiddleware(_ => Task.CompletedTask, Options.Create(new BffOptions { ClientIpSecret = secret }));
        await middleware.InvokeAsync(context);

        Assert.Null(context.Connection.RemoteIpAddress);
    }

    [Fact]
    public async Task ForgotPassword_WaitsForTheFloor_AndAnswersTheSameForUnknownEmails()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        await using var slow = factory.WithWebHostBuilder(b => b.UseSetting("Auth:ForgotPasswordFloorSeconds", "0.4")
            .ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(
                new Dictionary<string, string?> { ["Auth:ForgotPasswordFloorSeconds"] = "0.4" })));
        using var client = slow.CreateClient();

        foreach (var email in new[] { "admin@jadded.eg", "nobody@jadded.eg" })
        {
            var watch = System.Diagnostics.Stopwatch.StartNew();
            using var response = await client.PostAsJsonAsync("/api/auth/password/forgot", new { email });
            watch.Stop();

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.True(watch.Elapsed >= TimeSpan.FromMilliseconds(350), $"{email}: {watch.Elapsed}");
            var data = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data");
            Assert.True(data.GetProperty("sent").GetBoolean());
            Assert.Equal(60, data.GetProperty("cooldownSeconds").GetInt32());
        }

        Assert.Equal(["admin@jadded.eg"], factory.EmailSender.CodesByEmail.Keys);
    }

    [Fact]
    public async Task Login_RefusalCarriesRetryAfter_AndDeleteWithoutABodyAsksForProof()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login", new { email = "admin@jadded.eg", password = "Admin@123456" });
        var token = (await login.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data").GetProperty("accessToken").GetString();

        using var delete = new HttpRequestMessage(HttpMethod.Delete, "/api/auth/me");
        delete.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var deleted = await client.SendAsync(delete);
        for (var i = 0; i < 5; i++)
        {
            await client.PostAsJsonAsync("/api/auth/login", new { email = "x@jadded.eg", password = "Wrong12345" });
        }

        using var refused = await client.PostAsJsonAsync("/api/auth/login", new { email = "x@jadded.eg", password = "Wrong12345" });

        // Admins are refused before any proof is looked at.
        Assert.Equal(HttpStatusCode.Forbidden, deleted.StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, refused.StatusCode);
        Assert.NotNull(refused.Headers.RetryAfter);
    }

    [Fact]
    public async Task DeleteMe_WithoutABody_AnswersReauthRequired()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();
        await client.PostAsJsonAsync("/api/auth/register", new
        {
            fullName = "No Body", acceptedTermsVersion = "2026-12-25", email = "nobody@jadded.eg", password = "StrongPass123!", phoneNumber = "01055555555",
        });
        var verify = await client.PostAsJsonAsync(
            "/api/auth/email-otp/verify", new { email = "nobody@jadded.eg", code = factory.EmailSender.CodesByEmail["nobody@jadded.eg"] });
        var token = (await verify.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data").GetProperty("accessToken").GetString();

        using var delete = new HttpRequestMessage(HttpMethod.Delete, "/api/auth/me");
        delete.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var response = await client.SendAsync(delete);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("REAUTH_REQUIRED", body.GetProperty("error").GetProperty("code").GetString());
    }

    private sealed class ThrowingRunner : IScheduledJobRunner
    {
        public Task<IReadOnlyList<ScheduledJobResult>> RunAllAsync(CancellationToken cancellationToken) =>
            throw new InvalidOperationException("boom");
    }

    private sealed class ProductionFactory(string? origin) : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Production");
            builder.ConfigureAppConfiguration((_, config) =>
            {
                var settings = new Dictionary<string, string?>
                {
                    ["ConnectionStrings:Database"] = "",
                    ["Migrations:Enabled"] = "false",
                    ["Jobs:Enabled"] = "false",
                    ["FileStorage:Provider"] = "local",
                    ["Secrets:EncryptionKey"] = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
                    ["Auth:SigningKey"] = "production-test-signing-key-32-bytes-or-more",
                    ["AllowedHosts"] = "*",
                };
                if (origin is not null)
                {
                    settings["Cors:AllowedOrigins:0"] = origin;
                }

                config.AddInMemoryCollection(settings);
            });
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<ApplicationDBContext>>();
                services.RemoveAll<ApplicationDBContext>();
                services.RemoveAll<IApplicationDBContext>();
                services.RemoveAll<NpgsqlDataSource>();
                services.AddDbContextPool<ApplicationDBContext>(options => options.UseInMemoryDatabase("production-cors"));
                services.AddScoped<IApplicationDBContext>(sp => sp.GetRequiredService<ApplicationDBContext>());
            });
        }
    }
}
