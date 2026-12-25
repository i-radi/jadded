using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Features.Config;
using Jadded.BackgroundJobs;
using Jadded.Domain.Users;
using Jadded.Persistence;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Auth;

namespace Jadded.Tests.Unit.Legal;

/// <summary>STORY-058: terms acceptance, deletion on request and the credential retention period.</summary>
public sealed class TermsAndAccountDeletionTests
{
    private const string Current = LegalDocuments.CurrentVersion;

    [Theory]
    [InlineData(null, HttpStatusCode.UnprocessableEntity, "TERMS_ACCEPTANCE_REQUIRED")]
    [InlineData("", HttpStatusCode.UnprocessableEntity, "TERMS_ACCEPTANCE_REQUIRED")]
    [InlineData("2020-01-01", HttpStatusCode.Conflict, "TERMS_VERSION_OUTDATED")]
    public async Task Register_WithoutTheCurrentVersion_CreatesNothing(string? version, HttpStatusCode status, string code)
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();

        var refused = await SendAsync(client, HttpMethod.Post, "/api/auth/register", null, Registration("no@jadded.eg", version));

        Assert.Equal((status, code), (refused.Status, refused.Code));
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDBContext>();
        Assert.False(await db.Users.AnyAsync(u => u.Email == "no@jadded.eg"));
    }

    [Fact]
    public async Task Register_RecordsTheAcceptance_AndAcceptIsOnlyNeededAfterAVersionChange()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();
        var config = await client.GetFromJsonAsync<JsonElement>("/api/config/public");
        Assert.Equal(Current, config.GetProperty("data").GetProperty("termsVersion").GetString());

        var user = await SignUpAsync(client, factory, "yes@jadded.eg", "01011111111");
        Assert.False(user.Data.GetProperty("requiresTermsAcceptance").GetBoolean());

        // As if the terms changed since this account accepted them.
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDBContext>();
            var stored = await db.Users.SingleAsync(u => u.Id == user.Id);
            stored.TermsAcceptedVersion = "2020-01-01";
            await db.SaveChangesAsync();
        }

        var me = await SendAsync(client, HttpMethod.Get, "/api/auth/me", user.Token);
        var login = await SendAsync(client, HttpMethod.Post, "/api/auth/login", null, new { email = "yes@jadded.eg", password = "StrongPass123!" });
        const string Url = "/api/auth/terms/accept";
        var anonymous = await SendAsync(client, HttpMethod.Post, Url, null, new { version = Current });
        var missing = await SendAsync(client, HttpMethod.Post, Url, user.Token, new { });
        var outdated = await SendAsync(client, HttpMethod.Post, Url, user.Token, new { version = "2020-01-01" });
        var accepted = await SendAsync(client, HttpMethod.Post, Url, user.Token, new { version = Current });
        var again = await SendAsync(client, HttpMethod.Post, Url, user.Token, new { version = Current });

        Assert.True(me.Data.GetProperty("requiresTermsAcceptance").GetBoolean());
        Assert.True(login.Data.GetProperty("user").GetProperty("requiresTermsAcceptance").GetBoolean());
        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.Status);
        Assert.Equal((HttpStatusCode.UnprocessableEntity, "TERMS_ACCEPTANCE_REQUIRED"), (missing.Status, missing.Code));
        Assert.Equal((HttpStatusCode.Conflict, "TERMS_VERSION_OUTDATED"), (outdated.Status, outdated.Code));
        Assert.False(accepted.Data.GetProperty("requiresTermsAcceptance").GetBoolean());
        Assert.Equal(HttpStatusCode.OK, again.Status);

        await using var verify = factory.Services.CreateAsyncScope();
        var context = verify.ServiceProvider.GetRequiredService<ApplicationDBContext>();
        var history = await context.AuditLogs
            .Where(a => a.Action == "TERMS_ACCEPTED" && a.Target == $"user:{user.Id}")
            .ToListAsync();
        // One from registration, one from the accept call; the repeated call added none.
        Assert.Equal([Current, Current], history.Select(a => a.NewValue));
        var row = await context.Users.SingleAsync(u => u.Id == user.Id);
        Assert.Equal(Current, row.TermsAcceptedVersion);
        Assert.NotNull(row.TermsAcceptedAt);
    }

    [Fact]
    public async Task Register_AcceptsAName_OfTheFullAllowedLength()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();

        var longest = await SendAsync(client, HttpMethod.Post, "/api/auth/register", null, Registration("long@jadded.eg", Current, fullName: new string('a', 160)));
        var tooLong = await SendAsync(client, HttpMethod.Post, "/api/auth/register", null, Registration("longer@jadded.eg", Current, fullName: new string('a', 161)));

        Assert.Equal(HttpStatusCode.Created, longest.Status);
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.Status);
    }

    [Fact]
    public async Task AdminDeleteAccount_HasTheSelfDeletionEffects_IsAudited_AndRefusesAdmins()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();
        var user = await SignUpAsync(client, factory, "gone@jadded.eg", "01022222222");
        var login = await SendAsync(client, HttpMethod.Post, "/api/auth/login", null, new { email = "admin@jadded.eg", password = "Admin@123456" });
        var admin = login.Data.GetProperty("accessToken").GetString()!;
        var adminId = login.Data.GetProperty("user").GetProperty("id").GetGuid();
        var url = $"/api/admin/users/{user.Id}/delete-account";
        var body = new { reason = "Emailed from the registered address" };

        var notAdmin = await SendAsync(client, HttpMethod.Post, url, user.Token, body);
        var shortReason = await SendAsync(client, HttpMethod.Post, url, admin, new { reason = "no" });
        var adminTarget = await SendAsync(client, HttpMethod.Post, $"/api/admin/users/{adminId}/delete-account", admin, body);
        var deleted = await SendAsync(client, HttpMethod.Post, url, admin, body);
        var again = await SendAsync(client, HttpMethod.Post, url, admin, body);
        var oldSession = await SendAsync(client, HttpMethod.Get, "/api/auth/me", user.Token);

        Assert.Equal(HttpStatusCode.Forbidden, notAdmin.Status);
        Assert.Equal(HttpStatusCode.BadRequest, shortReason.Status);
        Assert.Equal((HttpStatusCode.Conflict, "CONFLICT"), (adminTarget.Status, adminTarget.Code));
        Assert.Equal(HttpStatusCode.NoContent, deleted.Status);
        Assert.Equal(HttpStatusCode.NotFound, again.Status);
        Assert.Equal(HttpStatusCode.Unauthorized, oldSession.Status);

        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDBContext>();
        var row = await db.Users.IgnoreQueryFilters().SingleAsync(u => u.Id == user.Id);
        Assert.True(row.IsDeleted);
        Assert.Equal(adminId, row.DeletedBy);
        Assert.Equal("Deleted User", row.FullName);
        Assert.Equal($"deleted-{user.Id:N}@deleted.jadded.local", row.Email);
        Assert.Null(row.PhoneNumber);
        Assert.Equal(Current, row.TermsAcceptedVersion);
        Assert.All(await db.RefreshTokens.Where(t => t.UserId == user.Id).ToListAsync(), t => Assert.NotNull(t.RevokedAt));
        Assert.True(await db.PendingFileDeletions.AnyAsync(p => p.StorageKey.Contains(user.Id.ToString("N"))));
        var audit = await db.AuditLogs.SingleAsync(a => a.Action == "USER_DELETED_BY_ADMIN");
        Assert.Equal((adminId, $"user:{user.Id}", body.reason), (audit.ActorId, audit.Target, audit.Reason));
    }

    [Fact]
    public async Task Purge_RemovesSessionsAndCodes_ExpiredForMoreThanThirtyDays()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"credential-purge-{Guid.NewGuid():N}")
            .Options;
        await using var db = new ApplicationDBContext(options);
        foreach (var (age, deleted) in new[] { (31, false), (31, true), (29, false), (-1, false) })
        {
            db.RefreshTokens.Add(new RefreshToken
            {
                Id = Guid.NewGuid(),
                UserId = Guid.NewGuid(),
                TokenHash = $"token-{age}-{deleted}",
                ExpiresAt = now.AddDays(-age),
                IsDeleted = deleted,
            });
            db.OtpCodes.Add(new OtpCode
            {
                Id = Guid.NewGuid(),
                UserId = Guid.NewGuid(),
                CodeHash = $"code-{age}-{deleted}",
                ExpiresAt = now.AddDays(-age),
                IsDeleted = deleted,
            });
        }

        await db.SaveChangesAsync();

        await ExpiredCredentialPurger.PurgeAsync(db, new EfPersistenceOperations(db), clock);

        Assert.Equal(
            ["token--1-False", "token-29-False"],
            (await db.RefreshTokens.IgnoreQueryFilters().Select(t => t.TokenHash).ToListAsync()).Order(StringComparer.Ordinal));
        Assert.Equal(
            ["code--1-False", "code-29-False"],
            (await db.OtpCodes.IgnoreQueryFilters().Select(t => t.CodeHash).ToListAsync()).Order(StringComparer.Ordinal));
    }

    private static object Registration(string email, string? version, string phone = "01099999999", string fullName = "Terms User") =>
        new { fullName, email, password = "StrongPass123!", phoneNumber = phone, acceptedTermsVersion = version };

    private static async Task<(string Token, Guid Id, JsonElement Data)> SignUpAsync(
        HttpClient client, AuthEndToEndHttpTests.InMemoryAuthApiFactory factory, string email, string phone)
    {
        await SendAsync(client, HttpMethod.Post, "/api/auth/register", null, Registration(email, Current, phone));
        var verified = await SendAsync(client, HttpMethod.Post, "/api/auth/email-otp/verify", null, new { email, code = factory.EmailSender.CodesByEmail[email] });
        var user = verified.Data.GetProperty("user");
        return (verified.Data.GetProperty("accessToken").GetString()!, user.GetProperty("id").GetGuid(), user);
    }

    private static async Task<(HttpStatusCode Status, string? Code, JsonElement Data)> SendAsync(
        HttpClient client, HttpMethod method, string url, string? token, object? body = null)
    {
        using var request = new HttpRequestMessage(method, url);
        if (token is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        }

        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        using var response = await client.SendAsync(request);
        var text = await response.Content.ReadAsStringAsync();
        if (text.Length == 0)
        {
            return (response.StatusCode, null, default);
        }

        var json = JsonSerializer.Deserialize<JsonElement>(text);
        var code = json.TryGetProperty("error", out var error) && error.ValueKind == JsonValueKind.Object
            ? error.GetProperty("code").GetString()
            : null;
        var data = json.TryGetProperty("data", out var value) ? value : default;
        return (response.StatusCode, code, data);
    }
}
