using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Jadded.Application.Common;

/// <summary>
/// Redacts secrets, tokens, API keys, and PII from third-party inbound/outbound HTTP URLs and payloads.
/// </summary>
public static partial class HttpPayloadRedactor
{
    public const int MaxLoggedBodyLength = 65_536;
    private const string Redacted = "***REDACTED***";

    private static readonly HashSet<string> SensitiveKeys = new(StringComparer.OrdinalIgnoreCase)
    {
        "password", "currentPassword", "newPassword", "passcode", "secret", "client_secret", "clientSecret",
        "token", "access_token", "accessToken", "refresh_token", "refreshToken", "id_token", "idToken",
        "api_key", "apiKey", "apikey", "authorization", "signature",
        "webhook_secret", "webhookSecret", "secret_token", "secretToken",
        "hmac", "hmac_secret", "hmacSecret", "cardNumber", "card_number", "pan", "cvv", "cvc",
        "iban", "privateKey", "private_key", "secret_key", "secretKey", "public_key", "publicKey",
        "code", "otp", "verify_token", "verifyToken",
        "phone", "phone_number", "phoneNumber", "mobile", "email", "national_id", "nationalId"
    };

    public static string RedactUrl(string? rawUrl)
    {
        if (string.IsNullOrWhiteSpace(rawUrl))
        {
            return string.Empty;
        }

        var qIdx = rawUrl.IndexOf('?', StringComparison.Ordinal);
        if (qIdx < 0)
        {
            return rawUrl;
        }

        var basePart = rawUrl[..qIdx];
        var queryPart = rawUrl[(qIdx + 1)..];
        var redactedQuery = QuerySecretRegex().Replace(queryPart, "$1=***REDACTED***");
        return $"{basePart}?{redactedQuery}";
    }

    public static string RedactBody(string? body)
    {
        if (string.IsNullOrEmpty(body))
        {
            return string.Empty;
        }

        var trimmed = body.TrimStart();
        string output;
        if (trimmed.StartsWith('{') || trimmed.StartsWith('['))
        {
            try
            {
                var node = JsonNode.Parse(body);
                if (node is not null)
                {
                    RedactJsonNode(node);
                    output = node.ToJsonString(new JsonSerializerOptions { WriteIndented = false });
                }
                else
                {
                    output = body;
                }
            }
            catch (JsonException)
            {
                output = PlainTextSecretRegex().Replace(body, "$1***REDACTED***");
            }
        }
        else
        {
            output = PlainTextSecretRegex().Replace(body, "$1***REDACTED***");
        }

        return output.Length <= MaxLoggedBodyLength
            ? output
            : string.Concat(output.AsSpan(0, MaxLoggedBodyLength), "...[TRUNCATED]");
    }

    private static void RedactJsonNode(JsonNode node)
    {
        if (node is JsonObject obj)
        {
            foreach (var key in obj.Select(kv => kv.Key).ToList())
            {
                if (SensitiveKeys.Contains(key))
                {
                    obj[key] = Redacted;
                }
                else if (obj[key] is { } child)
                {
                    RedactJsonNode(child);
                }
            }
        }
        else if (node is JsonArray array)
        {
            foreach (var item in array)
            {
                if (item is not null)
                {
                    RedactJsonNode(item);
                }
            }
        }
    }

    [GeneratedRegex(@"(?i)\b(api_key|apikey|token|access_token|refresh_token|secret|secret_token|key|signature|password|hmac|client_secret|clientSecret|public_key|publicKey|verify_token|code|otp|t)=([^&]*)")]
    private static partial Regex QuerySecretRegex();

    [GeneratedRegex(@"(?i)((?:authorization|bearer|api[_-]?key|token|secret|password|passcode|signature|code|otp)\s*[:=]\s*)([^\r\n&""']+)")]
    private static partial Regex PlainTextSecretRegex();
}
