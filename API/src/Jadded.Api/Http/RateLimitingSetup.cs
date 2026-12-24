using System.Globalization;
using System.Threading.RateLimiting;
using Microsoft.Extensions.Options;
using Jadded.Domain.Commons;

namespace Jadded.Api.Http;

public sealed class RateLimitOptions
{
    public const string SectionName = "RateLimit";

    public int PermitsPerMinute { get; set; } = 300;
    public int AuthPermitsPerMinute { get; set; } = 30;
    public int AiPermitsPerMinute { get; set; } = 20;
    public int ContactRevealPermitsPerHour { get; set; } = 30;
}

public static class RateLimitingSetup
{
    public const string AuthPolicy = "auth";
    public const string AiPolicy = "ai";
    public const string ContactRevealPolicy = "contact-reveal";
    private const string CallerClaim = "sub";

    public static IServiceCollection AddAppRateLimiting(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<RateLimitOptions>(configuration.GetSection(RateLimitOptions.SectionName));

        services.AddRateLimiter(limiter =>
        {
            limiter.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

            limiter.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
            {
                if (context.Request.Path.StartsWithSegments("/health", StringComparison.OrdinalIgnoreCase))
                {
                    return RateLimitPartition.GetNoLimiter("health");
                }

                return RateLimitPartition.GetFixedWindowLimiter(
                    $"global:{CallerKey(context)}",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = context.RequestServices.GetRequiredService<IOptions<RateLimitOptions>>().Value.PermitsPerMinute,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 0,
                    });
            });

            limiter.AddPolicy(AuthPolicy, context => RateLimitPartition.GetFixedWindowLimiter(
                $"auth:{CallerKey(context)}",
                _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = context.RequestServices.GetRequiredService<IOptions<RateLimitOptions>>().Value.AuthPermitsPerMinute,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                }));

            limiter.AddPolicy(AiPolicy, context => RateLimitPartition.GetFixedWindowLimiter(
                $"ai:{CallerKey(context)}",
                _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = context.RequestServices.GetRequiredService<IOptions<RateLimitOptions>>().Value.AiPermitsPerMinute,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                }));

            // Seller contact reveals: per signed-in user, per hour. Guests are not partitioned here because
            // the endpoint answers them with 401 CONTACT_AUTH_REQUIRED (the global limiter still applies).
            limiter.AddPolicy(ContactRevealPolicy, context =>
                context.User.FindFirst(CallerClaim)?.Value is { Length: > 0 } user
                    ? RateLimitPartition.GetFixedWindowLimiter(
                        $"contact-reveal:user:{user}",
                        _ => new FixedWindowRateLimiterOptions
                        {
                            PermitLimit = Math.Max(1, context.RequestServices.GetRequiredService<IOptions<RateLimitOptions>>().Value.ContactRevealPermitsPerHour),
                            Window = TimeSpan.FromHours(1),
                            QueueLimit = 0,
                        })
                    : RateLimitPartition.GetNoLimiter("contact-reveal:anonymous"));

            limiter.OnRejected = async (rejected, ct) =>
            {
                if (rejected.Lease.TryGetMetadata(MetadataName.RetryAfter, out var wait))
                {
                    rejected.HttpContext.Response.Headers.RetryAfter = ((int)wait.TotalSeconds).ToString(CultureInfo.InvariantCulture);
                }

                await rejected.HttpContext.Response.WriteAsJsonAsync(
                    ApiErrorResponse.Create(
                        ApiErrorCodes.RateLimited,
                        "Too many requests. Please try again shortly.",
                        requestId: rejected.HttpContext.TraceIdentifier),
                    ct);
            };
        });

        return services;
    }

    private static string CallerKey(HttpContext context) =>
        context.User.FindFirst(CallerClaim)?.Value is { Length: > 0 } user
            ? $"user:{user}"
            : $"ip:{context.Connection.RemoteIpAddress}";
}
