using Refit;

namespace RadiBoilerplate.Infrastructure.Http;

public interface IMoyasarRefitApi
{
    [Post("/v1/payments")]
    Task<HttpResponseMessage> CreatePaymentAsync(
        [Header("Authorization")] string authorization,
        [Body] object body,
        CancellationToken ct = default);

    [Post("/v1/payments/{paymentId}/refund")]
    Task<HttpResponseMessage> RefundPaymentAsync(
        string paymentId,
        [Header("Authorization")] string authorization,
        [Body] object body,
        CancellationToken ct = default);
}
