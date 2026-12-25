using Microsoft.AspNetCore.Cors.Infrastructure;
using Microsoft.Extensions.Options;

namespace Jadded.Api.Http;

public static class CorsSetup
{
    public const string ProductionMessage =
        "Cors:AllowedOrigins must list the Web origins in Production: absolute https origins without a path or trailing slash, never '*'.";

    public static bool IsProductionOrigin(string? origin) =>
        Uri.TryCreate(origin, UriKind.Absolute, out var uri)
        && uri.Scheme == Uri.UriSchemeHttps
        && !uri.Host.Contains('*', StringComparison.Ordinal)
        && uri.UserInfo.Length == 0
        // Equal to scheme://host[:port] only when there is no path, slash, query or default port.
        && string.Equals(uri.GetLeftPart(UriPartial.Authority), origin, StringComparison.OrdinalIgnoreCase);

    public static bool IsValidForProduction(IReadOnlyCollection<string> origins) =>
        origins.Count > 0 && origins.All(IsProductionOrigin);

    public static IServiceCollection AddAppCors(this IServiceCollection services, bool writesSwaggerFile)
    {
        services.AddCors();
        services.AddOptions<CorsOptions>()
            .Configure<IConfiguration>((cors, configuration) => cors.AddDefaultPolicy(policy =>
            {
                var origins = Origins(configuration);
                // "*" with credentials throws while building; Production rejects it in the validation below.
                if (origins.Length > 0 && !origins.Contains("*"))
                {
                    policy.WithOrigins(origins).AllowCredentials();
                }
                else
                {
                    policy.AllowAnyOrigin();
                }

                policy.AllowAnyHeader()
                    .AllowAnyMethod()
                    .WithExposedHeaders(
                        RequestContextLoggingMiddleware.RequestIdHeader,
                        RequestContextLoggingMiddleware.CorrelationIdHeader,
                        "Retry-After",
                        "Content-Disposition");
            }))
            .Validate<IConfiguration, IHostEnvironment>(
                (_, configuration, environment) =>
                    writesSwaggerFile || !environment.IsProduction() || IsValidForProduction(Origins(configuration)),
                ProductionMessage)
            .ValidateOnStart();
        return services;
    }

    private static string[] Origins(IConfiguration configuration) =>
        configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
}
