using Microsoft.AspNetCore.Http.Features;

namespace RadiBoilerplate.Api.Http;

public static class TokenResponseCompression
{
    public static bool IsTokenRoute(PathString path) =>
        path.StartsWithSegments("/api/auth", StringComparison.OrdinalIgnoreCase);

    public static Task SkipForTokenRoutes(HttpContext context, RequestDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        if (IsTokenRoute(context.Request.Path)
            && context.Features.Get<IHttpsCompressionFeature>() is { } compression)
        {
            compression.Mode = HttpsCompressionMode.DoNotCompress;
        }

        return next(context);
    }
}
