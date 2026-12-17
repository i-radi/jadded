using System.Diagnostics;
using System.Text;
using Microsoft.Extensions.Logging;
using RadiBoilerplate.Application.Common;

namespace RadiBoilerplate.Infrastructure.Http;

public sealed partial class ExternalHttpLoggingHandler(
    ILogger<ExternalHttpLoggingHandler> logger,
    bool logBodies) : DelegatingHandler
{
    public ExternalHttpLoggingHandler(ILogger<ExternalHttpLoggingHandler> logger)
        : this(logger, logBodies: true)
    {
    }

    protected override async Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request,
        CancellationToken cancellationToken)
    {
        var method = request.Method.Method;
        var safeUrl = HttpPayloadRedactor.RedactUrl(request.RequestUri?.ToString());
        var requestBody = logBodies ? string.Empty : "[body not logged]";

        if (logBodies && request.Content is not null)
        {
            await request.Content.LoadIntoBufferAsync(cancellationToken);
            requestBody = HttpPayloadRedactor.RedactBody(await request.Content.ReadAsStringAsync(cancellationToken));
        }

        var sw = Stopwatch.StartNew();
        try
        {
            var response = await base.SendAsync(request, cancellationToken);
            sw.Stop();

            var responseBody = string.Empty;
            var length = response.Content?.Headers.ContentLength;
            if (!logBodies)
            {
                responseBody = "[body not logged]";
            }
            else if (response.Content is not null && (length is null || length > HttpPayloadRedactor.MaxLoggedBodyLength))
            {
                responseBody = length is null ? "[body not logged: unknown length]" : $"[body not logged: {length} bytes]";
            }
            else if (response.Content is not null)
            {
                var bytes = await response.Content.ReadAsByteArrayAsync(cancellationToken);
                responseBody = HttpPayloadRedactor.RedactBody(Encoding.UTF8.GetString(bytes));

                var headers = response.Content.Headers;
                var buffered = new ByteArrayContent(bytes);
                foreach (var header in headers)
                {
                    buffered.Headers.TryAddWithoutValidation(header.Key, header.Value);
                }

                response.Content = buffered;
            }

            LogOutboundCompleted(logger, method, safeUrl, (int)response.StatusCode, sw.ElapsedMilliseconds, requestBody, responseBody);
            return response;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            sw.Stop();
            LogOutboundFailed(logger, method, safeUrl, sw.ElapsedMilliseconds, requestBody, ex);
            throw;
        }
    }

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "Outbound HTTP {Method} {Url} -> {StatusCode} ({ElapsedMs} ms) Request={RequestBody} Response={ResponseBody}")]
    private static partial void LogOutboundCompleted(
        ILogger logger,
        string method,
        string url,
        int statusCode,
        long elapsedMs,
        string requestBody,
        string responseBody);

    [LoggerMessage(
        Level = LogLevel.Error,
        Message = "Outbound HTTP {Method} {Url} failed ({ElapsedMs} ms) Request={RequestBody}")]
    private static partial void LogOutboundFailed(
        ILogger logger,
        string method,
        string url,
        long elapsedMs,
        string requestBody,
        Exception exception);
}
