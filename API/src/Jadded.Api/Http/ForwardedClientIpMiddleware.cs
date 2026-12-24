using System.Net;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;

namespace Jadded.Api.Http;

public sealed class BffOptions
{
    public const string SectionName = "Bff";
    public const int MinSecretLength = 32;

    /// <summary>Shared with the Web server. Unset (or too short) turns the feature off.</summary>
    public string ClientIpSecret { get; set; } = string.Empty;
}

/// <summary>
/// The Web server calls the API for its visitors, so it forwards their address. It is believed only with the
/// shared secret; anything else is ignored silently. Neither header is ever logged or passed further.
/// </summary>
internal sealed class ForwardedClientIpMiddleware(RequestDelegate next, IOptions<BffOptions> options)
{
    public const string ClientIpHeader = "X-Client-IP";
    public const string SecretHeader = "X-Client-IP-Secret";

    private readonly byte[]? _secret = options.Value.ClientIpSecret.Length >= BffOptions.MinSecretLength
        ? Encoding.UTF8.GetBytes(options.Value.ClientIpSecret)
        : null;

    public Task InvokeAsync(HttpContext context)
    {
        var headers = context.Request.Headers;
        if (_secret is not null
            && headers.TryGetValue(SecretHeader, out var secret)
            && CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(secret.ToString()), _secret)
            && TryParseAddress(headers[ClientIpHeader].ToString(), out var address))
        {
            context.Connection.RemoteIpAddress = address;
        }

        headers.Remove(SecretHeader);
        headers.Remove(ClientIpHeader);
        return next(context);
    }

    // IPAddress.TryParse also accepts bare numbers such as "1".
    private static bool TryParseAddress(string value, out IPAddress? address)
    {
        address = null;
        return (value.Contains(':', StringComparison.Ordinal) || value.Count(c => c == '.') == 3)
               && IPAddress.TryParse(value, out address);
    }
}
