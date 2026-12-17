using Refit;

namespace RadiBoilerplate.Infrastructure.Http;

/// <summary>
/// Reference Refit interface showing how third-party HTTP integrations are declared and registered.
/// </summary>
public interface ISampleExternalRefitApi
{
    [Get("/health")]
    Task<ApiResponse<string>> GetHealthAsync(CancellationToken cancellationToken = default);
}
