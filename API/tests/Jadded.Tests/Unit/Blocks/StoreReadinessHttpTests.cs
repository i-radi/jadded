using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Auth;

namespace Jadded.Tests.Unit.Blocks;

/// <summary>STORY-060 routes, shapes and validation as the clients see them.</summary>
public sealed class StoreReadinessHttpTests
{
    [Fact]
    public async Task Blocks_RoundTripOverHttp()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();
        var buyer = await SignUpAsync(client, factory, "buyer@jadded.eg", "01011111111");
        var seller = await SignUpAsync(client, factory, "seller@jadded.eg", "01022222222");

        var blocked = await SendAsync(client, HttpMethod.Post, "/api/blocks", buyer.Token, new { userId = seller.Id });
        var list = await SendAsync(client, HttpMethod.Get, "/api/blocks?page=1&pageSize=10", buyer.Token);
        var tooBig = await SendAsync(client, HttpMethod.Get, "/api/blocks?pageSize=51", buyer.Token);

        Assert.Equal(seller.Id, blocked.Data.GetProperty("userId").GetGuid());
        Assert.True(blocked.Data.GetProperty("blocked").GetBoolean());
        var item = list.Data.GetProperty("items")[0];
        Assert.Equal(seller.Id, item.GetProperty("userId").GetGuid());
        Assert.Equal("Store User", item.GetProperty("displayName").GetString());
        Assert.True(item.TryGetProperty("avatarUrl", out _));
        Assert.True(item.TryGetProperty("blockedAt", out _));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, tooBig.Status);
        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(client, HttpMethod.Delete, $"/api/blocks/{seller.Id}", buyer.Token)).Status);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/blocks")).StatusCode);
    }

    [Fact]
    public async Task AdminPhoneActions_VerifyAndClear_WithAudit()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();
        var user = await SignUpAsync(client, factory, "reviewer@jadded.eg", "01033333333");
        var admin = await AdminAsync(client);
        var verifyUrl = $"/api/admin/users/{user.Id}/verify-phone";
        var clearUrl = $"/api/admin/users/{user.Id}/clear-phone";
        var reason = new { reason = "Store reviewer account" };

        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(client, HttpMethod.Post, verifyUrl, user.Token, reason)).Status);
        Assert.Equal(HttpStatusCode.BadRequest, (await SendAsync(client, HttpMethod.Post, verifyUrl, admin, new { reason = "no" })).Status);
        var verified = await SendAsync(client, HttpMethod.Post, verifyUrl, admin, reason);
        await SendAsync(client, HttpMethod.Post, verifyUrl, admin, reason);
        var cleared = await SendAsync(client, HttpMethod.Post, clearUrl, admin, reason);
        var again = await SendAsync(client, HttpMethod.Post, clearUrl, admin, reason);
        var noPhone = await SendAsync(client, HttpMethod.Post, verifyUrl, admin, reason);
        var unknown = await SendAsync(client, HttpMethod.Post, $"/api/admin/users/{Guid.NewGuid()}/clear-phone", admin, reason);

        Assert.True(verified.Data.GetProperty("isPhoneVerified").GetBoolean());
        Assert.False(cleared.Data.GetProperty("isPhoneVerified").GetBoolean());
        Assert.Equal(JsonValueKind.Null, cleared.Data.GetProperty("phoneNumber").ValueKind);
        Assert.Equal(HttpStatusCode.OK, again.Status);
        Assert.Equal((HttpStatusCode.Conflict, "PHONE_NOT_SET"), (noPhone.Status, noPhone.Code));
        Assert.Equal(HttpStatusCode.NotFound, unknown.Status);

        await using var scope = factory.Services.CreateAsyncScope();
        var audit = await scope.ServiceProvider.GetRequiredService<ApplicationDBContext>().AuditLogs
            .Where(a => a.Action.StartsWith("PHONE_"))
            .OrderBy(a => a.Action)
            .ToListAsync();
        Assert.Equal(["PHONE_CLEARED_BY_ADMIN", "PHONE_VERIFIED_BY_ADMIN"], audit.Select(a => a.Action));
        Assert.Equal("333", audit[0].OldValue);
    }

    [Fact]
    public async Task MobileSettings_AreValidated_Kept_Cleared_AndPublic()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();
        var admin = await AdminAsync(client);
        const string Url = "/api/admin/feature-flags";

        object Body(string? ios = null, string? storeIos = null) => new
        {
            launchPromoEnabled = false,
            singleBoostPriceEgp = 25,
            requireWhatsAppOtpOnFirstListing = false,
            minVersionIos = ios,
            storeUrlIos = storeIos,
        };

        var before = await client.GetFromJsonAsync<JsonElement>("/api/config/public");
        Assert.Equal(JsonValueKind.Null, before.GetProperty("data").GetProperty("minVersionIos").ValueKind);

        foreach (var bad in new[] { Body("1.2.3.4"), Body("v1"), Body("1000"), Body(storeIos: "http://a.example/x"), Body(storeIos: "/x") })
        {
            var refused = await SendAsync(client, HttpMethod.Put, Url, admin, bad);
            Assert.Equal((HttpStatusCode.UnprocessableEntity, "VALIDATION_ERROR"), (refused.Status, refused.Code));
        }

        await SendAsync(client, HttpMethod.Put, Url, admin, Body("1.2.0", "https://apps.apple.com/app/id1"));
        var kept = await SendAsync(client, HttpMethod.Put, Url, admin, Body());
        var after = (await client.GetFromJsonAsync<JsonElement>("/api/config/public")).GetProperty("data");

        Assert.Equal("1.2.0", kept.Data.GetProperty("minVersionIos").GetString());
        Assert.Equal("1.2.0", after.GetProperty("minVersionIos").GetString());
        Assert.Equal("https://apps.apple.com/app/id1", after.GetProperty("storeUrlIos").GetString());
        Assert.Equal(JsonValueKind.Null, after.GetProperty("minVersionAndroid").ValueKind);
        Assert.Equal(JsonValueKind.Null, after.GetProperty("storeUrlAndroid").ValueKind);

        var cleared = await SendAsync(client, HttpMethod.Put, Url, admin, Body("", ""));
        Assert.Equal(JsonValueKind.Null, cleared.Data.GetProperty("minVersionIos").ValueKind);
        Assert.Equal(JsonValueKind.Null, cleared.Data.GetProperty("storeUrlIos").ValueKind);
    }

    [Fact]
    public async Task EditProfile_NeverDowngradesAMerchant_AndANewNumberLosesVerification()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();
        var user = await SignUpAsync(client, factory, "shop@jadded.eg", "01044444444");
        var admin = await AdminAsync(client);
        await SendAsync(client, HttpMethod.Post, $"/api/admin/users/{user.Id}/verify-phone", admin, new { reason = "checked" });

        object Profile(string type, string phone, string? showroom = null) =>
            new { fullName = "Shop Owner", phoneNumber = phone, accountType = type, showroomName = showroom };

        var merchant = await SendAsync(client, HttpMethod.Put, "/api/auth/profile", user.Token, Profile("Merchant", "01044444444", "Home Shop"));
        var again = await SendAsync(client, HttpMethod.Put, "/api/auth/profile", user.Token, Profile("Individual", "01055555555"));

        Assert.True(merchant.Data.GetProperty("isPhoneVerified").GetBoolean());
        Assert.Equal("Merchant", again.Data.GetProperty("accountType").GetString());
        Assert.Equal("Home Shop", again.Data.GetProperty("showroomName").GetString());
        Assert.False(again.Data.GetProperty("isPhoneVerified").GetBoolean());
    }

    private static async Task<(string Token, Guid Id)> SignUpAsync(
        HttpClient client, AuthEndToEndHttpTests.InMemoryAuthApiFactory factory, string email, string phone)
    {
        await client.PostAsJsonAsync("/api/auth/register", new { fullName = "Store User", acceptedTermsVersion = "2026-12-25", email, password = "StrongPass123!", phoneNumber = phone });
        var verified = await client.PostAsJsonAsync("/api/auth/email-otp/verify", new { email, code = factory.EmailSender.CodesByEmail[email] });
        var data = (await verified.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data");
        return (data.GetProperty("accessToken").GetString()!, data.GetProperty("user").GetProperty("id").GetGuid());
    }

    private static async Task<string> AdminAsync(HttpClient client)
    {
        var login = await client.PostAsJsonAsync("/api/auth/login", new { email = "admin@jadded.eg", password = "Admin@123456" });
        return (await login.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data").GetProperty("accessToken").GetString()!;
    }

    private static async Task<(HttpStatusCode Status, JsonElement Data, string? Code)> SendAsync(
        HttpClient client, HttpMethod method, string url, string token, object? body = null)
    {
        using var request = new HttpRequestMessage(method, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        using var response = await client.SendAsync(request);
        var text = await response.Content.ReadAsStringAsync();
        if (text.Length == 0)
        {
            return (response.StatusCode, default, null);
        }

        var json = JsonSerializer.Deserialize<JsonElement>(text);
        var data = json.TryGetProperty("data", out var d) ? d : default;
        var code = json.TryGetProperty("error", out var e) && e.ValueKind == JsonValueKind.Object
            ? e.GetProperty("code").GetString()
            : null;
        return (response.StatusCode, data, code);
    }
}
