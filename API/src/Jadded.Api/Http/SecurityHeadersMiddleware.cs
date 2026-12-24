namespace Jadded.Api.Http;

/// <summary>
/// Adds the security headers to every response, including refusals and errors. First in the pipeline; the
/// headers are set when the response starts, so the exception handler cannot remove them.
/// </summary>
internal sealed class SecurityHeadersMiddleware(RequestDelegate next)
{
    public const string StrictTransportSecurity = "max-age=31536000; includeSubDomains";
    public const string ContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'";

    public Task InvokeAsync(HttpContext context)
    {
        context.Response.OnStarting(static state =>
        {
            var http = (HttpContext)state;
            var headers = http.Response.Headers;
            headers.XContentTypeOptions = "nosniff";
            headers.XFrameOptions = "DENY";
            headers["Referrer-Policy"] = "no-referrer";

            // The forwarded-headers middleware has not run for requests refused by the host filter.
            if (http.Request.IsHttps
                || string.Equals(http.Request.Headers["X-Forwarded-Proto"].ToString(), "https", StringComparison.OrdinalIgnoreCase))
            {
                headers.StrictTransportSecurity = StrictTransportSecurity;
            }

            // Swagger UI loads its own scripts and styles.
            if (!http.Request.Path.StartsWithSegments("/swagger") && !http.Request.Path.StartsWithSegments("/openapi"))
            {
                headers.ContentSecurityPolicy = ContentSecurityPolicy;
            }

            return Task.CompletedTask;
        }, context);

        return next(context);
    }
}
