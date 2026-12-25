using System.Text.RegularExpressions;

namespace Jadded.Application.Common;

public static partial class EgyptianPhoneHelper
{
    [GeneratedRegex(@"^(\+20|0)?1[0125][0-9]{8}$", RegexOptions.CultureInvariant)]
    private static partial Regex EgyptianMobileRegex();

    public static bool IsValid(string? phone) =>
        !string.IsNullOrWhiteSpace(phone) && EgyptianMobileRegex().IsMatch(ToAsciiDigits(phone.Trim()));

    public static string Normalize(string phone)
    {
        var trimmed = ToAsciiDigits(phone.Trim());
        if (trimmed.StartsWith("+20", StringComparison.Ordinal))
        {
            return trimmed;
        }

        if (trimmed.StartsWith('0'))
        {
            return string.Concat("+20", trimmed.AsSpan(1));
        }

        return string.Concat("+20", trimmed);
    }

    /// <summary>Arabic-Indic, Persian and other Unicode digits would otherwise bypass the unique index.</summary>
    private static string ToAsciiDigits(string value) =>
        string.Create(value.Length, value, static (chars, source) =>
        {
            for (var i = 0; i < source.Length; i++)
            {
                var current = source[i];
                chars[i] = !char.IsAsciiDigit(current) && char.IsDigit(current)
                    ? (char)('0' + (int)char.GetNumericValue(current))
                    : current;
            }
        });
}
