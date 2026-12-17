using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Options;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Files;
using RadiBoilerplate.Application.Notifications;
using RadiBoilerplate.Application.Payments;
using RadiBoilerplate.Persistence.Context;

namespace RadiBoilerplate.Api.Http;

public static class StartupOptionsValidation
{
    public const string ProviderUrlMessage = "Configured PaymentProvider base URLs must be absolute https URLs.";
    public const string TestToolsMessage = "TestTools:Enabled must be false in Production.";

    public static bool IsValidPaymentProviders(PaymentProviderOptions providers) =>
        providers is not null
        && IsHttpsUrl(providers.PaymobEg.BaseUrl, required: false)
        && IsHttpsUrl(providers.PaymobEg.PayoutBaseUrl, required: false)
        && IsHttpsUrl(providers.PaymobKsa.BaseUrl, required: false)
        && IsHttpsUrl(providers.PaymobKsa.PayoutBaseUrl, required: false)
        && IsHttpsUrl(providers.KashierEg.BaseUrl, required: true)
        && IsHttpsUrl(providers.KashierEg.RefundBaseUrl, required: true)
        && IsHttpsUrl(providers.MoyasarKsa.BaseUrl, required: false);

    public static IServiceCollection AddStartupOptionsValidation(this IServiceCollection services, bool writesSwaggerFile)
    {
        if (writesSwaggerFile)
        {
            return services;
        }

        services.AddOptions<TestToolsOptions>()
            .Validate<IHostEnvironment>((opts, env) => !env.IsProduction() || !opts.Enabled, TestToolsMessage)
            .ValidateOnStart();

        services.AddOptions<PaymentProviderOptions>()
            .Validate(IsValidPaymentProviders, ProviderUrlMessage)
            .ValidateOnStart();

        services.AddOptions<EmailOptions>()
            .Validate<IHostEnvironment>((opts, env) => !env.IsProduction() || !string.Equals(opts.Provider, "log", StringComparison.OrdinalIgnoreCase),
                "Email:Provider cannot be 'log' in Production.")
            .ValidateOnStart();

        services.AddOptions<FileStorageOptions>().ValidateOnStart();
        return services;
    }

    private static bool IsHttpsUrl(string? value, bool required) =>
        string.IsNullOrWhiteSpace(value)
            ? !required
            : Uri.TryCreate(value.Trim(), UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps;
}

public sealed class ConfirmReferencedUploadsMiddleware(RequestDelegate next)
{
    public const int MaxReferencesPerRequest = 40;

    public async Task InvokeAsync(HttpContext context, IOptions<FileStorageOptions> storageOptions)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(storageOptions);

        var storage = storageOptions.Value;
        if (string.Equals(storage.Provider, "s3", StringComparison.OrdinalIgnoreCase)
            && storage.S3.TagPendingUploads
            && Guid.TryParse(context.User.FindFirst("sub")?.Value, out var callerId)
            && context.Request.HasJsonContentType())
        {
            var uploads = context.RequestServices.GetRequiredService<IPendingUploads>();
            if (uploads.IsTracking)
            {
                context.Request.EnableBuffering();
                using var reader = new StreamReader(context.Request.Body, leaveOpen: true);
                var body = await reader.ReadToEndAsync(context.Request.Body.CanSeek ? context.RequestAborted : CancellationToken.None);
                context.Request.Body.Position = 0;

                var ownPrefix = $"{callerId:D}/";
                var keys = ExtractMatchingStrings(body, ownPrefix);
                if (keys.Count > MaxReferencesPerRequest)
                {
                    throw new RadiBoilerplate.Application.Common.ValidationException(
                        new Dictionary<string, string> { ["path"] = $"At most {MaxReferencesPerRequest} file references can be confirmed at once." },
                        new Dictionary<string, string> { ["path"] = RadiBoilerplate.Domain.Commons.ApiErrorCodes.InvalidFile });
                }

                foreach (var key in keys)
                {
                    await uploads.ConfirmAsync(key, context.RequestAborted);
                }
            }
        }

        await next(context);
    }

    private static List<string> ExtractMatchingStrings(string json, string prefix)
    {
        var results = new List<string>();
        if (string.IsNullOrWhiteSpace(json))
        {
            return results;
        }

        try
        {
            using var doc = JsonDocument.Parse(json);
            Walk(doc.RootElement, prefix, results);
        }
        catch (JsonException)
        {
            // Ignore malformed bodies; model binding handles the error cleanly.
        }

        return results;
    }

    private static void Walk(JsonElement element, string prefix, List<string> results)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var prop in element.EnumerateObject())
                {
                    Walk(prop.Value, prefix, results);
                }
                break;
            case JsonValueKind.Array:
                foreach (var item in element.EnumerateArray())
                {
                    Walk(item, prefix, results);
                }
                break;
            case JsonValueKind.String:
                var val = element.GetString();
                if (!string.IsNullOrEmpty(val) && val.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                {
                    results.Add(val);
                }
                break;
        }
    }
}

internal sealed class JobsHealthCheck(ApplicationDBContext db) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        try
        {
            var latestPerJob = await db.JobHealthLogs
                .AsNoTracking()
                .OrderByDescending(x => x.RecordedAt)
                .Take(20)
                .ToListAsync(cancellationToken);

            var failed = latestPerJob
                .GroupBy(x => x.Source, StringComparer.OrdinalIgnoreCase)
                .Select(g => g.First())
                .Where(x => !x.IsHealthy)
                .Select(x => $"{x.Source}:{x.Detail}")
                .ToList();

            return failed.Count == 0
                ? HealthCheckResult.Healthy()
                : HealthCheckResult.Degraded($"Unhealthy jobs: {string.Join(", ", failed)}");
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            return HealthCheckResult.Unhealthy("Jobs health check failed.", ex);
        }
    }
}
