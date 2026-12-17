using Microsoft.AspNetCore.HostFiltering;
using Microsoft.Extensions.Primitives;

namespace RadiBoilerplate.Api.Http;

public sealed class AllowedHostsMiddleware(RequestDelegate next, IConfiguration configuration)
{
    public const string Key = "AllowedHosts";

    private readonly List<StringSegment> _allowed = Parse(configuration[Key]);

    public Task InvokeAsync(HttpContext context)
    {
        ArgumentNullException.ThrowIfNull(context);

        var host = context.Request.Headers.Host.ToString();
        if (_allowed.Count == 0
            || context.Request.Path.StartsWithSegments("/health", StringComparison.OrdinalIgnoreCase)
            || host.Length == 0
            || HostString.MatchesAny(host, _allowed))
        {
            return next(context);
        }

        context.Response.StatusCode = StatusCodes.Status400BadRequest;
        return Task.CompletedTask;
    }

    private static List<StringSegment> Parse(string? value)
    {
        var hosts = (value ?? string.Empty).Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return hosts.Any(h => h is "*" or "0.0.0.0" or "[::]")
            ? []
            : hosts.Select(h => new StringSegment(h)).ToList();
    }
}

public static class AllowedHostsSetup
{
    public static IServiceCollection AddAllowedHostsFilter(this IServiceCollection services) =>
        services.PostConfigure<HostFilteringOptions>(options => options.AllowedHosts = ["*"]);
}
