using System.Collections.Concurrent;
using System.Text.Json;

namespace RadiBoilerplate.Application.Common;

/// <summary>
/// Converts enums to and from UPPER_SNAKE_CASE text used in the database and API.
/// </summary>
public static class EnumText
{
    private static readonly ConcurrentDictionary<Type, Dictionary<string, object>> ByText = new();

    public static string ToText<T>(T value) where T : struct, Enum =>
        JsonNamingPolicy.SnakeCaseUpper.ConvertName(value.ToString());

    public static T Parse<T>(string text) where T : struct, Enum =>
        TryParse<T>(text, out var value) ? value : throw new ArgumentException($"'{text}' is not a valid {typeof(T).Name}.");

    public static bool TryParse<T>(string? text, out T value) where T : struct, Enum
    {
        var map = ByText.GetOrAdd(typeof(T), static type =>
            Enum.GetValues(type).Cast<object>().ToDictionary(v => JsonNamingPolicy.SnakeCaseUpper.ConvertName(v.ToString()!), v => v));
        if (text is not null && map.TryGetValue(text, out var found))
        {
            value = (T)found;
            return true;
        }

        value = default;
        return false;
    }
}
