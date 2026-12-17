using Refit;

namespace RadiBoilerplate.Infrastructure.Http;

public interface IPaymobRefitApi
{
    [Post("/v1/intention/")]
    Task<HttpResponseMessage> CreateIntentionAsync(
        [Header("Authorization")] string authorization,
        [Body] object body,
        CancellationToken ct = default);

    [Post("/api/acceptance/void_refund/refund")]
    Task<HttpResponseMessage> RefundAsync(
        [Header("Authorization")] string authorization,
        [Body] object body,
        CancellationToken ct = default);

    [Post("/o/token/")]
    Task<HttpResponseMessage> RequestPayoutTokenAsync(
        [Header("Authorization")] string basicAuthorization,
        [Body(BodySerializationMethod.UrlEncoded)] IDictionary<string, string> form,
        CancellationToken ct = default);

    [Post("/api/v1/disburse/")]
    Task<HttpResponseMessage> DisburseAsync(
        [Header("Authorization")] string authorization,
        [Body] object body,
        CancellationToken ct = default);
}
