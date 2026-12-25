using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Jadded.Application.Notifications;
using Jadded.Tests.Unit.Auth;

namespace Jadded.Tests.Integration;

/// <summary>The real application, its migrator included, on a real PostgreSQL.</summary>
public sealed class PostgresApiFactory : WebApplicationFactory<Program>
{
    public const string AdminEmail = "admin@jadded.test";
    public const string AdminPassword = "Admin@123456";
    public const string Password = "StrongPass123!";

    private readonly string _connectionString;

    public PostgresApiFactory(string connectionString) => _connectionString = connectionString;

    internal AuthEndToEndHttpTests.CapturingEmailSender EmailSender { get; } = new();

    public async Task<(string AccessToken, string RefreshToken, Guid UserId)> RegisterAsync(HttpClient client, string email, string phone)
    {
        using var register = await client.PostAsJsonAsync("/api/auth/register", Registration(email, phone));
        Assert.Equal(HttpStatusCode.Created, register.StatusCode);
        using var verify = await client.PostAsJsonAsync(
            "/api/auth/email-otp/verify",
            new { email, code = EmailSender.CodesByEmail[email] });
        return Session(await DataAsync(verify));
    }

    public static async Task<(string AccessToken, string RefreshToken, Guid UserId)> LoginAdminAsync(HttpClient client)
    {
        using var login = await client.PostAsJsonAsync("/api/auth/login", new { email = AdminEmail, password = AdminPassword });
        return Session(await DataAsync(login));
    }

    public static object Registration(string email, string phone) =>
        new { fullName = "Integration User", acceptedTermsVersion = "2026-12-25", email, password = Password, phoneNumber = phone, accountType = "Individual" };

    public static async Task<HttpResponseMessage> GetAsync(HttpClient client, string url, string? accessToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        if (accessToken is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        }

        return await client.SendAsync(request);
    }

    public static async Task<JsonElement> DataAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        Assert.True(response.IsSuccessStatusCode, $"{(int)response.StatusCode}: {body}");
        using var document = JsonDocument.Parse(body);
        return document.RootElement.GetProperty("data").Clone();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("Jobs:Enabled", "false");
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            // Both are set so that nothing in user secrets or the environment can point at another database.
            ["ConnectionStrings:Database"] = _connectionString,
            ["ConnectionStrings:DirectDatabase"] = _connectionString,
            ["Migrations:Enabled"] = "true",
            ["Auth:ForgotPasswordFloorSeconds"] = "0",
            ["TestTools:Enabled"] = "false",
            ["RateLimit:PermitsPerMinute"] = "100000",
            ["RateLimit:AuthPermitsPerMinute"] = "100000",
            ["BootstrapAdmin:Email"] = AdminEmail,
            ["BootstrapAdmin:Password"] = AdminPassword,
            ["BootstrapAdmin:FullName"] = "Integration Admin",
            ["Secrets:EncryptionKey"] = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        }));
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IEmailSender>();
            services.AddSingleton<IEmailSender>(EmailSender);
        });
    }

    private static (string, string, Guid) Session(JsonElement data) =>
        (data.GetProperty("accessToken").GetString()!,
         data.GetProperty("refreshToken").GetString()!,
         data.GetProperty("user").GetProperty("id").GetGuid());
}

/// <summary>A database plus the application running on it.</summary>
// xUnit disposes it through IAsyncLifetime.
[System.Diagnostics.CodeAnalysis.SuppressMessage("Design", "CA1001", Justification = "Disposed by IAsyncLifetime.DisposeAsync.")]
public sealed class PostgresApiFixture : PostgresFixture
{
    private PostgresApiFactory? _factory;

    public PostgresApiFactory Factory => _factory ?? throw new InvalidOperationException("No test database.");

    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        if (PostgresTestDatabase.IsConfigured)
        {
            _factory = new PostgresApiFactory(Database.ConnectionString);
            using var client = _factory.CreateClient(); // Starts the host: migrations and the bootstrap admin.
        }
    }

    public override async Task DisposeAsync()
    {
        if (_factory is not null)
        {
            await _factory.DisposeAsync();
        }

        await base.DisposeAsync();
    }
}
