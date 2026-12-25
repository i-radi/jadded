using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Diagnostics;
using Sentry;
using Sentry.AspNetCore;
using Sentry.Extensibility;

namespace Jadded.Api.Http;

/// <summary>
/// Error reporting (STORY-062): off without <c>Sentry:Dsn</c>, errors only, and nothing personal leaves the process.
/// </summary>
public static partial class SentryScrubbing
{
    private const string Filtered = "[filtered]";

    private static readonly HashSet<string> SensitiveHeaders = new(StringComparer.OrdinalIgnoreCase)
    {
        "Authorization", "Cookie", "Set-Cookie", "X-Jobs-Secret", "X-Client-IP", "X-Client-IP-Secret",
        "X-Hub-Signature-256", "X-Forwarded-For", "Forwarded", "Referer",
    };

    /// <summary>A DSN that the SDK can parse; anything else would make the API fail to start.</summary>
    public static bool IsUsableDsn(string? dsn) =>
        Uri.TryCreate(dsn, UriKind.Absolute, out var uri)
        && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp)
        && uri.UserInfo.Length > 0
        && uri.AbsolutePath.Trim('/').Length > 0;

    [LoggerMessage(Level = LogLevel.Warning, Message = "Sentry:Dsn is not a valid DSN; error reporting is off.")]
    public static partial void LogUnusableDsn(ILogger logger);

    public static void Configure(SentryAspNetCoreOptions options, string? deploymentEnvironment)
    {
        ArgumentNullException.ThrowIfNull(options);
        if (string.IsNullOrWhiteSpace(options.Environment) && !string.IsNullOrWhiteSpace(deploymentEnvironment))
        {
            options.Environment = deploymentEnvironment;
        }

        // Set after configuration binding, so no environment variable can relax these.
        options.SendDefaultPii = false;
        options.MaxRequestBodySize = RequestSize.None;
        options.TracesSampleRate = null;
        options.TracesSampler = null;
        options.ProfilesSampleRate = null;
        options.EnableLogs = false;
        options.AutoSessionTracking = false;
        options.CaptureFailedRequests = false;
        options.DisableSentryHttpMessageHandler = true;
        options.TracePropagationTargets = [];
        options.DisableDiagnosticSourceIntegration();
        options.MinimumBreadcrumbLevel = LogLevel.Information;
        options.MinimumEventLevel = LogLevel.Error;
        options.SetBeforeSend((e, _) => Scrub(e));
        options.SetBeforeBreadcrumb((breadcrumb, _) => Scrub(breadcrumb));
    }

    /// <summary>Returns null for an event that must not be sent (an expected client error).</summary>
    public static SentryEvent? Scrub(SentryEvent sentryEvent)
    {
        ArgumentNullException.ThrowIfNull(sentryEvent);

        // EF Core logs failures that the API answers with 409; a real 500 is captured again at the handler.
        if (sentryEvent.Logger?.StartsWith("Microsoft.EntityFrameworkCore", StringComparison.Ordinal) == true
            || (sentryEvent.Exception is { } exception && ApiExceptionHandler.IsExpected(exception)))
        {
            return null;
        }

        var request = sentryEvent.Request;
        request.Data = null;
        request.Cookies = null;
        request.QueryString = null;
        request.Url = Text(request.Url);
        request.Env.Clear();
        foreach (var name in request.Headers.Keys.ToList())
        {
            if (SensitiveHeaders.Contains(name))
            {
                request.Headers.Remove(name);
            }
            else
            {
                request.Headers[name] = Text(request.Headers[name])!;
            }
        }

        sentryEvent.User = new SentryUser { Id = sentryEvent.User.Id };
        sentryEvent.ServerName = null;

        if (sentryEvent.Message is { } message)
        {
            sentryEvent.Message = new SentryMessage { Formatted = Text(message.Formatted ?? message.Message) };
        }

        if (sentryEvent.SentryExceptions is { } exceptions)
        {
            var list = exceptions.ToList();
            foreach (var item in list)
            {
                item.Value = Text(item.Value);
            }

            sentryEvent.SentryExceptions = list;
        }

        foreach (var (key, value) in sentryEvent.Extra.ToList())
        {
            // Log parameters and scope values may be any object; its text is scrubbed like any other.
            sentryEvent.SetExtra(key, Text(value?.ToString()));
        }

        foreach (var (key, value) in sentryEvent.Tags.ToList())
        {
            sentryEvent.SetTag(key, Text(value)!);
        }

        return sentryEvent;
    }

    public static Breadcrumb? Scrub(Breadcrumb breadcrumb)
    {
        ArgumentNullException.ThrowIfNull(breadcrumb);

        // Development-only log lines print verification codes in words no pattern catches.
        if (breadcrumb.Message?.Contains("DEV ONLY", StringComparison.Ordinal) == true
            || breadcrumb.Message?.Contains("verification code for", StringComparison.Ordinal) == true)
        {
            return null;
        }

        var data = breadcrumb.Data?.ToDictionary(pair => pair.Key, pair => Text(pair.Value) ?? string.Empty);
        return new Breadcrumb(Text(breadcrumb.Message) ?? string.Empty, breadcrumb.Type ?? "default", data, breadcrumb.Category, breadcrumb.Level);
    }

    /// <summary>Removes query strings, database key values, e-mail addresses, phone numbers, tokens and codes.</summary>
    public static string? Text(string? value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return value;
        }

        var result = QueryString().Replace(value, "$1");
        result = PostgresKeyValue().Replace(result, "=(" + Filtered + ")");
        result = PostgresFailingRow().Replace(result, "Failing row contains (" + Filtered + ")");
        result = Jwt().Replace(result, Filtered);
        result = SecretPair().Replace(result, "$1" + Filtered);
        result = Email().Replace(result, Filtered);
        return EgyptianPhone().Replace(result, Filtered);
    }

    [GeneratedRegex(@"((?:https?://|/)[^\s?""']*)\?[^\s""')]*")]
    private static partial Regex QueryString();

    [GeneratedRegex(@"=\((?:[^()]|\([^()]*\))*\)")]
    private static partial Regex PostgresKeyValue();

    [GeneratedRegex(@"Failing row contains \(.*\)", RegexOptions.Singleline)]
    private static partial Regex PostgresFailingRow();

    [GeneratedRegex(@"eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*")]
    private static partial Regex Jwt();

    [GeneratedRegex(@"((?:token|code|password|secret|otp)[""']?\s*=\s*)[^&\s""',;]+", RegexOptions.IgnoreCase)]
    private static partial Regex SecretPair();

    [GeneratedRegex(@"[\p{L}\p{Nd}._%+-]+(?:@|%40)[\p{L}\p{Nd}.-]+\.\p{L}{2,}")]
    private static partial Regex Email();

    // \d also matches Arabic-Indic and Persian digits.
    [GeneratedRegex(@"(?<![\p{L}\d])(?:(?:\+|00|%2B)?[2٢۲][ -]?[0٠۰][ -]?|[0٠۰])?[1١۱][ -]?[0125٠١٢٥۰۱۲۵](?:[ -]?\d){8}(?![\p{L}\d])")]
    private static partial Regex EgyptianPhone();
}

/// <summary>Adds the request id and route template, so an event can be matched to the logs.</summary>
internal sealed class SentryRequestTags(IHttpContextAccessor accessor) : ISentryEventProcessor
{
    public SentryEvent? Process(SentryEvent @event)
    {
        if (accessor.HttpContext is { } context)
        {
            @event.SetTag("requestId", context.TraceIdentifier);

            // The exception handler clears the endpoint; the original one stays on its feature.
            var endpoint = context.GetEndpoint() ?? context.Features.Get<IExceptionHandlerFeature>()?.Endpoint;
            if ((endpoint as RouteEndpoint)?.RoutePattern.RawText is { } route)
            {
                @event.SetTag("route", route);
            }
        }

        return @event;
    }
}
