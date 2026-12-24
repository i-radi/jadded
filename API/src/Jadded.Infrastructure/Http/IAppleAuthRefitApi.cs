using System.Text.Json.Serialization;
using Refit;

namespace Jadded.Infrastructure.Http;

public sealed record AppleTokenResponse(
    [property: JsonPropertyName("access_token")] string? AccessToken,
    [property: JsonPropertyName("refresh_token")] string? RefreshToken);

public interface IAppleAuthRefitApi
{
    [Post("/auth/token")]
    Task<ApiResponse<AppleTokenResponse>> ExchangeAsync(
        [Body(BodySerializationMethod.UrlEncoded)] Dictionary<string, string> form,
        CancellationToken ct = default);

    [Post("/auth/revoke")]
    Task<HttpResponseMessage> RevokeAsync(
        [Body(BodySerializationMethod.UrlEncoded)] Dictionary<string, string> form,
        CancellationToken ct = default);
}
