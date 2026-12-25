using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

/// <summary>
/// Where a new account came from, as reported by the client on its first visit. It is optional marketing
/// data: anything malformed is dropped and never fails a sign-up.
/// </summary>
[JsonConverter(typeof(SignupAttributionConverter))]
public sealed record SignupAttribution(
    string? UtmSource = null,
    string? UtmMedium = null,
    string? UtmCampaign = null,
    string? UtmContent = null,
    string? ReferrerHost = null,
    string? LandingPath = null)
{
    public const int MaxValueLength = 200;
    public const int MaxLandingPathLength = 300;

    /// <summary>Stores the cleaned values on a newly created account (first touch).</summary>
    internal void ApplyTo(User user)
    {
        user.SignupUtmSource = Clean(UtmSource, MaxValueLength);
        user.SignupUtmMedium = Clean(UtmMedium, MaxValueLength);
        user.SignupUtmCampaign = Clean(UtmCampaign, MaxValueLength);
        user.SignupUtmContent = Clean(UtmContent, MaxValueLength);
        user.SignupReferrerHost = Clean(HostOf(Raw(ReferrerHost)), MaxValueLength);
        user.SignupLandingPath = Clean(PathOf(Raw(LandingPath)), MaxLandingPathLength);
    }

    private static string? Raw(string? value) => Clean(value, int.MaxValue);

    /// <summary>Trims, removes control characters and truncates; null when nothing is left.</summary>
    private static string? Clean(string? value, int maxLength)
    {
        if (value is null)
        {
            return null;
        }

        var builder = new StringBuilder(value.Length);
        foreach (var rune in value.EnumerateRunes())
        {
            if (Rune.IsControl(rune))
            {
                continue;
            }

            // Whole runes only, so truncation never splits a surrogate pair.
            if (builder.Length == 0 && Rune.IsWhiteSpace(rune))
            {
                continue;
            }

            if (builder.Length + rune.Utf16SequenceLength > maxLength)
            {
                break;
            }

            builder.Append(rune.ToString());
        }

        var cleaned = builder.ToString().TrimEnd();
        return cleaned.Length == 0 ? null : cleaned;
    }

    /// <summary>The host only, whether the client sent a bare host or a whole URL.</summary>
    private static string? HostOf(string? value)
    {
        if (value is null)
        {
            return null;
        }

        var url = value.Contains("://", StringComparison.Ordinal) ? value : $"https://{value}";
        return Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Host.Length > 0 ? uri.Host : null;
    }

    /// <summary>The path only: no scheme, host, query or fragment.</summary>
    private static string? PathOf(string? value)
    {
        if (value is null)
        {
            return null;
        }

        if (value.Contains("://", StringComparison.Ordinal))
        {
            return Uri.TryCreate(value, UriKind.Absolute, out var uri) ? uri.AbsolutePath : null;
        }

        var end = value.IndexOfAny(['?', '#']);
        var path = end < 0 ? value : value[..end];
        return path.StartsWith('/') && !path.StartsWith("//", StringComparison.Ordinal) ? path : null;
    }
}

/// <summary>Reads whatever the client sent and keeps the string fields; every other shape becomes null.</summary>
public sealed class SignupAttributionConverter : JsonConverter<SignupAttribution>
{
    public override SignupAttribution? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        using var document = JsonDocument.ParseValue(ref reader);
        var root = document.RootElement;
        return root.ValueKind == JsonValueKind.Object
            ? new SignupAttribution(
                Text(root, "utmSource"),
                Text(root, "utmMedium"),
                Text(root, "utmCampaign"),
                Text(root, "utmContent"),
                Text(root, "referrerHost"),
                Text(root, "landingPath"))
            : null;
    }

    public override void Write(Utf8JsonWriter writer, SignupAttribution value, JsonSerializerOptions options)
    {
        writer.WriteStartObject();
        writer.WriteString("utmSource", value.UtmSource);
        writer.WriteString("utmMedium", value.UtmMedium);
        writer.WriteString("utmCampaign", value.UtmCampaign);
        writer.WriteString("utmContent", value.UtmContent);
        writer.WriteString("referrerHost", value.ReferrerHost);
        writer.WriteString("landingPath", value.LandingPath);
        writer.WriteEndObject();
    }

    private static string? Text(JsonElement root, string name)
    {
        foreach (var property in root.EnumerateObject())
        {
            if (property.Name.Equals(name, StringComparison.OrdinalIgnoreCase)
                && property.Value.ValueKind == JsonValueKind.String)
            {
                try
                {
                    return property.Value.GetString();
                }
                catch (InvalidOperationException)
                {
                    // An unpaired surrogate escape cannot be read as text.
                    return null;
                }
            }
        }

        return null;
    }
}
