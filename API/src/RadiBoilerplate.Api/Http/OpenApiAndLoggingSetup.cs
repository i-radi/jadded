using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;
using RadiBoilerplate.Application.Common;

namespace RadiBoilerplate.Api.Http;

internal sealed class OpenApiDocumentSetup : IOpenApiDocumentTransformer
{
    public Task TransformAsync(OpenApiDocument document, OpenApiDocumentTransformerContext context, CancellationToken cancellationToken)
    {
        document.Info = new OpenApiInfo
        {
            Title = "RadiBoilerplate API",
            Version = "v1",
            Description = """
                Backend for RadiBoilerplate apps. Every response uses one envelope:
                `{ "success": true, "data": ... }` or `{ "success": false, "error": { "code", "message", "details" } }`.
                Send `Authorization: Bearer <token>` on authenticated calls.
                """,
        };

        document.Components ??= new OpenApiComponents();
        document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
        document.Components.SecuritySchemes["Bearer"] = new OpenApiSecurityScheme
        {
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
        };

        document.Security =
        [
            new OpenApiSecurityRequirement { [new OpenApiSecuritySchemeReference("Bearer", document)] = [] },
        ];

        return Task.CompletedTask;
    }
}

public static class LoggingSetup
{
    public static void Configure(ILoggingBuilder logging, IHostEnvironment environment)
    {
        ArgumentNullException.ThrowIfNull(logging);
        ArgumentNullException.ThrowIfNull(environment);

        if (environment.IsDevelopment())
        {
            return;
        }

        logging.ClearProviders();
        logging.AddJsonConsole(json =>
        {
            json.IncludeScopes = true;
            json.UseUtcTimestamp = true;
            json.TimestampFormat = "yyyy-MM-ddTHH:mm:ss.fffZ";
        });
    }
}

public static class ApiDescriptionExposure
{
    public static bool IsServed(IHostEnvironment environment, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(environment);
        ArgumentNullException.ThrowIfNull(configuration);
        return !environment.IsProduction() || DeploymentOptions.IsNonProductionDeployment(configuration);
    }
}
