using Refit;

namespace RadiBoilerplate.Infrastructure.Http;

public interface IKashierRefitApi
{
    [Post("/v3/payment/sessions")]
    Task<HttpResponseMessage> CreatePaymentSessionAsync(
        [Header("Authorization")] string secretKey,
        [Header("api-key")] string apiKey,
        [Body] object body,
        CancellationToken ct = default);

    [Post("/v2/transfers")]
    Task<HttpResponseMessage> CreateTransferAsync(
        [Header("Authorization")] string secretKey,
        [Header("api-key")] string apiKey,
        [Body] object body,
        CancellationToken ct = default);
}

public interface IKashierFepRefitApi
{
    [Put("/v3/orders/{orderId}/refund")]
    Task<HttpResponseMessage> RefundOrderAsync(
        string orderId,
        [Header("Authorization")] string secretKey,
        [Header("api-key")] string apiKey,
        [Body] object body,
        CancellationToken ct = default);
}
