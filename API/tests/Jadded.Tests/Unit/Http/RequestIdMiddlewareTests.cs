using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;
using Jadded.Application.Common.Interfaces;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Http;

public sealed class RequestIdMiddlewareTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task SuccessAndErrorResponses_AlwaysIncludeMatchingRequestUuid()
    {
        await using var factory = new InMemoryRequestIdApiFactory();
        using var client = factory.CreateClient();

        // 1. Success response (200 OK) includes valid UUID in JSON and headers
        var loginRes = await client.PostAsJsonAsync("/api/auth/login", new
        {
            email = "admin@jadded.eg",
            password = factory.AdminPassword,
        });
        Assert.Equal(HttpStatusCode.OK, loginRes.StatusCode);

        var loginHeaderId = AssertSingleUuidHeader(loginRes, "X-Request-Id");
        Assert.Equal(loginHeaderId, AssertSingleUuidHeader(loginRes, "X-Correlation-Id"));
        var loginBody = await loginRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal(loginHeaderId, loginBody.GetProperty("requestId").GetGuid());

        // 2. Error response (401 Unauthorized) includes valid UUID in JSON and headers
        var unauthRes = await client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthRes.StatusCode);
        var unauthHeaderId = AssertSingleUuidHeader(unauthRes, "X-Request-Id");
        var unauthBody = await unauthRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal(unauthHeaderId, unauthBody.GetProperty("requestId").GetGuid());

        // 3. Incoming valid X-Request-Id UUID is preserved and echoed back
        var clientRequestId = Guid.NewGuid();
        using var customReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { email = "admin@jadded.eg", password = "wrong-password" }),
        };
        customReq.Headers.Add("X-Request-Id", clientRequestId.ToString("D"));
        var customRes = await client.SendAsync(customReq);
        Assert.Equal(HttpStatusCode.Unauthorized, customRes.StatusCode);
        Assert.Equal(clientRequestId, AssertSingleUuidHeader(customRes, "X-Request-Id"));
        var customBody = await customRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal(clientRequestId, customBody.GetProperty("requestId").GetGuid());

        // 4. Invalid non-UUID X-Request-Id header is replaced with a newly generated UUID
        using var invalidReq = new HttpRequestMessage(HttpMethod.Get, "/api/auth/me");
        invalidReq.Headers.Add("X-Request-Id", "not-a-valid-uuid");
        var invalidRes = await client.SendAsync(invalidReq);
        Assert.Equal(HttpStatusCode.Unauthorized, invalidRes.StatusCode);
        var generatedId = AssertSingleUuidHeader(invalidRes, "X-Request-Id");
        var invalidBody = await invalidRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal(generatedId, invalidBody.GetProperty("requestId").GetGuid());

        // 5. 204 No Content response still includes X-Request-Id header
        var accessToken = loginBody.GetProperty("data").GetProperty("accessToken").GetString();
        var refreshToken = loginBody.GetProperty("data").GetProperty("refreshToken").GetString();
        using var logoutReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/logout")
        {
            Content = JsonContent.Create(new { refreshToken }),
        };
        logoutReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        var logoutRes = await client.SendAsync(logoutReq);
        Assert.Equal(HttpStatusCode.NoContent, logoutRes.StatusCode);
        _ = AssertSingleUuidHeader(logoutRes, "X-Request-Id");
    }

    private static Guid AssertSingleUuidHeader(HttpResponseMessage response, string headerName)
    {
        Assert.True(response.Headers.TryGetValues(headerName, out var values), $"Missing {headerName} header.");
        var raw = Assert.Single(values);
        Assert.True(Guid.TryParse(raw, out var parsed), $"{headerName} '{raw}' is not a valid UUID.");
        Assert.NotEqual(Guid.Empty, parsed);
        return parsed;
    }

    private sealed class InMemoryRequestIdApiFactory : WebApplicationFactory<Program>
    {
        private readonly string _dbName = $"jadded-reqid-{Guid.NewGuid():N}";
        public string AdminPassword { get; } = $"{Guid.NewGuid():N}!Aa1";

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Development");
            builder.ConfigureAppConfiguration((_, config) =>
            {
                config.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:Database"] = "",
                    ["Migrations:Enabled"] = "false",
                    ["Jobs:Enabled"] = "false",
                    ["TestTools:Enabled"] = "false",
                    ["BootstrapAdmin:Email"] = "admin@jadded.eg",
                    ["BootstrapAdmin:Password"] = AdminPassword,
                    ["BootstrapAdmin:FullName"] = "Jadded Admin",
                    ["Secrets:EncryptionKey"] = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)),
                });
            });

            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<ApplicationDBContext>>();
                services.RemoveAll<ApplicationDBContext>();
                services.RemoveAll<IApplicationDBContext>();
                services.RemoveAll<NpgsqlDataSource>();

                services.AddDbContextPool<ApplicationDBContext>(options =>
                    options.UseInMemoryDatabase(_dbName));
                services.AddScoped<IApplicationDBContext>(sp =>
                    sp.GetRequiredService<ApplicationDBContext>());
            });
        }
    }
}
