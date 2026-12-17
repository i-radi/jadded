using Refit;

namespace RadiBoilerplate.Infrastructure.Http;

public interface IResendRefitApi
{
    [Post("/emails")]
    Task<HttpResponseMessage> SendEmailAsync(
        [Header("Authorization")] string authorization,
        [Body] object payload,
        CancellationToken ct = default);
}
