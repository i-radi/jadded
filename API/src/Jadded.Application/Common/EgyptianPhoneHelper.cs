using System.Text.RegularExpressions;

namespace Jadded.Application.Common;

public static partial class EgyptianPhoneHelper
{
    [GeneratedRegex(@"^(\+20|0)?1[0125]\d{8}$", RegexOptions.CultureInvariant)]
    private static partial Regex EgyptianMobileRegex();

    public static bool IsValid(string? phone) =>
        !string.IsNullOrWhiteSpace(phone) && EgyptianMobileRegex().IsMatch(phone.Trim());

    public static string Normalize(string phone)
    {
        var trimmed = phone.Trim();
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
}
