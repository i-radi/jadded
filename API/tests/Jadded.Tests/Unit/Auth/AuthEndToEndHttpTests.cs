using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Notifications;
using Jadded.Domain.Users;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Security;

namespace Jadded.Tests.Unit.Auth;

public sealed class AuthEndToEndHttpTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task HttpAuthPipeline_BootstrapAdminAndUserFlow_SucceedsEndToEnd()
    {
        await using var factory = new InMemoryAuthApiFactory();
        using var client = factory.CreateClient();

        // 1. Seeded BootstrapAdmin can log in over HTTP
        var adminLoginRes = await client.PostAsJsonAsync("/api/auth/login", new
        {
            email = "admin@jadded.eg",
            password = "Admin@123456",
        });
        Assert.Equal(HttpStatusCode.OK, adminLoginRes.StatusCode);

        var adminBody = await adminLoginRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.True(adminBody.GetProperty("success").GetBoolean());
        var adminData = adminBody.GetProperty("data");
        Assert.Equal(UserRoles.Admin, adminData.GetProperty("user").GetProperty("role").GetString());

        var adminToken = adminData.GetProperty("accessToken").GetString();
        Assert.False(string.IsNullOrWhiteSpace(adminToken));

        // 2. Register a new regular user over HTTP (always role=User)
        var regRes = await client.PostAsJsonAsync("/api/auth/register", new
        {
            fullName = "Jadded Buyer",
            acceptedTermsVersion = "2026-12-25",
            email = "buyer@jadded.eg",
            password = "StrongPass123!",
            phoneNumber = "01012345678",
            accountType = "Individual",
            attribution = new { utmSource = "facebook", utmMedium = 5 },
        });
        Assert.Equal(HttpStatusCode.Created, regRes.StatusCode);

        var regBody = await regRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.True(regBody.GetProperty("success").GetBoolean());
        Assert.True(regBody.GetProperty("data").GetProperty("requiresEmailVerification").GetBoolean());

        var verifyOtpRes = await client.PostAsJsonAsync("/api/auth/email-otp/verify", new
        {
            email = "buyer@jadded.eg",
            code = factory.EmailSender.CodesByEmail["buyer@jadded.eg"],
        });
        Assert.Equal(HttpStatusCode.OK, verifyOtpRes.StatusCode);

        var verifyOtpBody = await verifyOtpRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.True(verifyOtpBody.GetProperty("success").GetBoolean());
        var regData = verifyOtpBody.GetProperty("data");
        var userId = regData.GetProperty("user").GetProperty("id").GetGuid();
        Assert.Equal(UserRoles.User, regData.GetProperty("user").GetProperty("role").GetString());
        Assert.Equal("+201012345678", regData.GetProperty("user").GetProperty("phoneNumber").GetString());

        var userAccessToken = regData.GetProperty("accessToken").GetString();
        var userRefreshToken = regData.GetProperty("refreshToken").GetString();

        // 2b. Non-admin gets 403 Forbidden on /api/admin/users/paged
        using var nonAdminReq = new HttpRequestMessage(HttpMethod.Get, "/api/admin/users/paged");
        nonAdminReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", userAccessToken);
        var nonAdminRes = await client.SendAsync(nonAdminReq);
        Assert.Equal(HttpStatusCode.Forbidden, nonAdminRes.StatusCode);

        // 2c. Admin can list users, reclassify to Merchant, and verify Merchant badge
        using var adminListReq = new HttpRequestMessage(HttpMethod.Get, "/api/admin/users/paged?page=1&pageSize=10");
        adminListReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var adminListRes = await client.SendAsync(adminListReq);
        Assert.Equal(HttpStatusCode.OK, adminListRes.StatusCode);

        using var reclassifyReq = new HttpRequestMessage(HttpMethod.Post, $"/api/admin/users/{userId}/reclassify-merchant")
        {
            Content = JsonContent.Create(new { showroomName = "Cairo Home Store", reason = "Commercial inventory" }),
        };
        reclassifyReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var reclassifyRes = await client.SendAsync(reclassifyReq);
        Assert.Equal(HttpStatusCode.OK, reclassifyRes.StatusCode);

        using var verifyReq = new HttpRequestMessage(HttpMethod.Post, $"/api/admin/users/{userId}/verify-merchant")
        {
            Content = JsonContent.Create(new { verified = true, note = "Verified showroom" }),
        };
        verifyReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var verifyRes = await client.SendAsync(verifyReq);
        Assert.Equal(HttpStatusCode.OK, verifyRes.StatusCode);

        // 3. GET /api/auth/me with Bearer token
        using var meReq = new HttpRequestMessage(HttpMethod.Get, "/api/auth/me");
        meReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", userAccessToken);
        var meRes = await client.SendAsync(meReq);
        Assert.Equal(HttpStatusCode.OK, meRes.StatusCode);

        var meBody = await meRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal("buyer@jadded.eg", meBody.GetProperty("data").GetProperty("email").GetString());

        // 4. POST /api/auth/refresh rotates refresh token
        var refreshRes = await client.PostAsJsonAsync("/api/auth/refresh", new
        {
            refreshToken = userRefreshToken,
        });
        Assert.Equal(HttpStatusCode.OK, refreshRes.StatusCode);

        var refreshBody = await refreshRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        var rotatedRefreshToken = refreshBody.GetProperty("data").GetProperty("refreshToken").GetString();
        Assert.NotEqual(userRefreshToken, rotatedRefreshToken);

        // 5. POST /api/auth/logout returns 204 NoContent
        using var logoutReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/logout")
        {
            Content = JsonContent.Create(new { refreshToken = rotatedRefreshToken }),
        };
        logoutReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", userAccessToken);
        var logoutRes = await client.SendAsync(logoutReq);
        Assert.Equal(HttpStatusCode.NoContent, logoutRes.StatusCode);

        // 6. Register another user and test DELETE /api/auth/me returns 204 NoContent
        var reg2Res = await client.PostAsJsonAsync("/api/auth/register", new
        {
            fullName = "Delete Me User",
            acceptedTermsVersion = "2026-12-25",
            email = "deleteme@jadded.eg",
            password = "StrongPass123!",
            phoneNumber = "01112345678",
            attribution = "not an object",
        });
        Assert.Equal(HttpStatusCode.Created, reg2Res.StatusCode);
        var verify2Res = await client.PostAsJsonAsync("/api/auth/email-otp/verify", new
        {
            email = "deleteme@jadded.eg",
            code = factory.EmailSender.CodesByEmail["deleteme@jadded.eg"],
        });
        Assert.Equal(HttpStatusCode.OK, verify2Res.StatusCode);
        var reg2Data = (await verify2Res.Content.ReadFromJsonAsync<JsonElement>(JsonOptions)).GetProperty("data");
        var delToken = reg2Data.GetProperty("accessToken").GetString();

        using var delReq = new HttpRequestMessage(HttpMethod.Delete, "/api/auth/me")
        {
            Content = JsonContent.Create(new { password = "StrongPass123!" }),
        };
        delReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", delToken);
        var delRes = await client.SendAsync(delReq);
        Assert.Equal(HttpStatusCode.NoContent, delRes.StatusCode);
    }

    [Fact]
    public async Task HttpAuthPipeline_BanUserImmediatelyBlocksJwtWith403UserBanned()
    {
        await using var factory = new InMemoryAuthApiFactory();
        using var client = factory.CreateClient();

        // Admin login
        var adminLoginRes = await client.PostAsJsonAsync("/api/auth/login", new
        {
            email = "admin@jadded.eg",
            password = "Admin@123456",
        });
        Assert.Equal(HttpStatusCode.OK, adminLoginRes.StatusCode);
        var adminToken = (await adminLoginRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions))
            .GetProperty("data").GetProperty("accessToken").GetString();

        // Register & verify regular user
        var regRes = await client.PostAsJsonAsync("/api/auth/register", new
        {
            fullName = "Ban Target",
            acceptedTermsVersion = "2026-12-25",
            email = "bantarget@jadded.eg",
            password = "StrongPass123!",
            phoneNumber = "01099999999",
        });
        Assert.Equal(HttpStatusCode.Created, regRes.StatusCode);

        var verifyRes = await client.PostAsJsonAsync("/api/auth/email-otp/verify", new
        {
            email = "bantarget@jadded.eg",
            code = factory.EmailSender.CodesByEmail["bantarget@jadded.eg"],
        });
        Assert.Equal(HttpStatusCode.OK, verifyRes.StatusCode);
        var userData = (await verifyRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions)).GetProperty("data");
        var userId = userData.GetProperty("user").GetProperty("id").GetGuid();
        var userJwt = userData.GetProperty("accessToken").GetString();
        var userRefresh = userData.GetProperty("refreshToken").GetString();

        // Warm CachedAccessTokenStateCheck with a valid /api/auth/me call
        using var meBeforeReq = new HttpRequestMessage(HttpMethod.Get, "/api/auth/me");
        meBeforeReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", userJwt);
        var meBeforeRes = await client.SendAsync(meBeforeReq);
        Assert.Equal(HttpStatusCode.OK, meBeforeRes.StatusCode);

        // Admin bans the user
        using var banReq = new HttpRequestMessage(HttpMethod.Post, $"/api/admin/users/{userId}/ban")
        {
            Content = JsonContent.Create(new { reason = "Policy violation during QA" }),
        };
        banReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var banRes = await client.SendAsync(banReq);
        Assert.Equal(HttpStatusCode.OK, banRes.StatusCode);

        // Immediately calling /api/auth/me with the previously valid JWT returns 403 USER_BANNED (NOT 401)
        using var meAfterReq = new HttpRequestMessage(HttpMethod.Get, "/api/auth/me");
        meAfterReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", userJwt);
        var meAfterRes = await client.SendAsync(meAfterReq);
        Assert.Equal(HttpStatusCode.Forbidden, meAfterRes.StatusCode);
        var meAfterBody = await meAfterRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal("USER_BANNED", meAfterBody.GetProperty("error").GetProperty("code").GetString());

        // Calling /api/auth/refresh also returns 403 USER_BANNED
        var refreshRes = await client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = userRefresh });
        Assert.Equal(HttpStatusCode.Forbidden, refreshRes.StatusCode);
        var refreshBody = await refreshRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal("USER_BANNED", refreshBody.GetProperty("error").GetProperty("code").GetString());
    }

    internal sealed class InMemoryAuthApiFactory : WebApplicationFactory<Program>
    {
        private readonly string _dbName = $"jadded-http-auth-{Guid.NewGuid():N}";
        public CapturingEmailSender EmailSender { get; } = new();

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Development");
            builder.ConfigureAppConfiguration((_, config) =>
            {
                config.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:Database"] = "",
                    ["Auth:ForgotPasswordFloorSeconds"] = "0",
                    ["Migrations:Enabled"] = "false",
                    ["Jobs:Enabled"] = "false",
                    ["TestTools:Enabled"] = "false",
                    ["BootstrapAdmin:Email"] = "admin@jadded.eg",
                    ["BootstrapAdmin:Password"] = "Admin@123456",
                    ["BootstrapAdmin:FullName"] = "Jadded Admin",
                    ["Secrets:EncryptionKey"] = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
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
                services.RemoveAll<IBackgroundWorkDispatcher>();
                services.AddSingleton<IBackgroundWorkDispatcher>(sp => new InlineDispatcher(sp));
                services.RemoveAll<IEmailSender>();
                services.AddSingleton<IEmailSender>(EmailSender);
            });
        }
    }

    internal sealed class CapturingEmailSender : IEmailSender
    {
        public Dictionary<string, string> CodesByEmail { get; } = new(StringComparer.OrdinalIgnoreCase);

        public List<EmailMessage> Messages { get; } = [];

        public Task SendAsync(EmailMessage message, CancellationToken ct = default)
        {
            Messages.Add(message);
            return Task.CompletedTask;
        }

        public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default)
        {
            CodesByEmail[toEmail] = code;
            return Task.CompletedTask;
        }
    }
}
