using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Jadded.Domain.Listings;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Auth;

/// <summary>STORY-049: the stored language is captured at registration, changeable, and used for messages.</summary>
public sealed class LanguageEndpointHttpTests
{
    [Fact]
    public async Task StoredLanguage_IsCapturedChangedAndUsed_NotTheAdminsHeader()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();

        var (englishToken, _) = await SignUpAsync(client, factory, "english@jadded.eg", "en-US");
        var (token, sellerId) = await SignUpAsync(client, factory, "arabic@jadded.eg", "ar-EG");
        Assert.Equal("en", await LanguageOfAsync(client, englishToken));
        Assert.Equal("ar", await LanguageOfAsync(client, token));

        Assert.Equal(HttpStatusCode.Unauthorized, (await PutLanguageAsync(client, null, "en")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PutLanguageAsync(client, token, "fr")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PutLanguageAsync(client, token, "EN")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PutLanguageAsync(client, token, null)).StatusCode);
        var changed = await PutLanguageAsync(client, token, "en");
        Assert.Equal(HttpStatusCode.OK, changed.StatusCode);
        Assert.Equal("en", (await DataAsync(changed)).GetProperty("preferredLanguage").GetString());
        Assert.Equal("ar", (await DataAsync(await PutLanguageAsync(client, token, "ar"))).GetProperty("preferredLanguage").GetString());

        var listingId = Guid.NewGuid();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDBContext>();
            db.Listings.Add(new Listing { Id = listingId, SellerId = sellerId, Title = "Fridge", Status = ListingStatuses.PendingReview });
            await db.SaveChangesAsync();
        }

        var login = await client.PostAsJsonAsync("/api/auth/login", new { email = "admin@jadded.eg", password = "Admin@123456" });
        using var approve = new HttpRequestMessage(HttpMethod.Post, $"/api/admin/listings/moderation/{listingId}/approve")
        {
            Content = JsonContent.Create(new { note = (string?)null }),
        };
        approve.Headers.Authorization = new AuthenticationHeaderValue("Bearer", (await DataAsync(login)).GetProperty("accessToken").GetString());
        approve.Headers.Add("Accept-Language", "en");
        var approved = await client.SendAsync(approve);

        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);
        Assert.Equal("إعلانك اتنشر ✅", Assert.Single(factory.EmailSender.Messages).Subject);
    }

    private static async Task<(string Token, Guid UserId)> SignUpAsync(
        HttpClient client, AuthEndToEndHttpTests.InMemoryAuthApiFactory factory, string email, string acceptLanguage)
    {
        using var register = new HttpRequestMessage(HttpMethod.Post, "/api/auth/register")
        {
            Content = JsonContent.Create(new { fullName = "Seller", acceptedTermsVersion = "2026-12-25", email, password = "StrongPass123!", phoneNumber = $"0101{(uint)email.GetHashCode(StringComparison.Ordinal) % 10_000_000:D7}", accountType = "Individual" }),
        };
        register.Headers.Add("Accept-Language", acceptLanguage);
        Assert.Equal(HttpStatusCode.Created, (await client.SendAsync(register)).StatusCode);

        var verified = await client.PostAsJsonAsync("/api/auth/email-otp/verify", new { email, code = factory.EmailSender.CodesByEmail[email] });
        var data = await DataAsync(verified);
        return (data.GetProperty("accessToken").GetString()!, data.GetProperty("user").GetProperty("id").GetGuid());
    }

    private static async Task<string?> LanguageOfAsync(HttpClient client, string token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/auth/me");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return (await DataAsync(await client.SendAsync(request))).GetProperty("preferredLanguage").GetString();
    }

    private static async Task<HttpResponseMessage> PutLanguageAsync(HttpClient client, string? token, string? language)
    {
        using var request = new HttpRequestMessage(HttpMethod.Put, "/api/auth/language") { Content = JsonContent.Create(new { language }) };
        if (token is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        }

        return await client.SendAsync(request);
    }

    private static async Task<JsonElement> DataAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data");
}
