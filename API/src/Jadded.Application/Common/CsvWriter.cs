using System.Globalization;
using System.Text;

namespace Jadded.Application.Common;

public sealed record CsvColumn<T>(string En, string Ar, Func<T, object?> Value);

/// <summary>A phone number, written so a spreadsheet keeps it as text.</summary>
public readonly record struct CsvPhone(string? Number);

/// <summary>UTF-8 with BOM, comma separated, CRLF, every field quoted, safe to open in a spreadsheet.</summary>
public static class CsvWriter
{
    public static byte[] Write<T>(IEnumerable<T> rows, IReadOnlyList<CsvColumn<T>> columns, bool arabic)
    {
        ArgumentNullException.ThrowIfNull(rows);
        ArgumentNullException.ThrowIfNull(columns);

        var csv = new StringBuilder();
        AppendRow(csv, columns.Select(c => Text(arabic ? c.Ar : c.En)));
        foreach (var row in rows)
        {
            AppendRow(csv, columns.Select(c => Format(c.Value(row), arabic)));
        }

        return [.. Encoding.UTF8.GetPreamble(), .. Encoding.UTF8.GetBytes(csv.ToString())];
    }

    private static void AppendRow(StringBuilder csv, IEnumerable<string> cells)
    {
        csv.AppendJoin(',', cells.Select(cell => $"\"{cell.Replace("\"", "\"\"", StringComparison.Ordinal)}\""));
        csv.Append("\r\n");
    }

    private static string Format(object? value, bool arabic) =>
        value switch
        {
            null => string.Empty,
            CsvPhone phone => Phone(phone.Number),
            string text => Text(text),
            DateTime utc => CairoCalendar.ToLocal(utc).ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture),
            bool flag => (flag, arabic) switch
            {
                (true, true) => "نعم",
                (false, true) => "لا",
                (true, false) => "Yes",
                _ => "No",
            },
            // Typed numbers and ids cannot carry a formula.
            IFormattable number => number.ToString(null, CultureInfo.InvariantCulture),
            _ => Text(value.ToString() ?? string.Empty),
        };

    /// <summary>A leading character a spreadsheet would read as a formula is neutralised with an apostrophe.</summary>
    private static string Text(string text) =>
        text.Length > 0 && text[0] is '=' or '+' or '-' or '@' or '\t' or '\r' or '\uFF1D' or '\uFF0B' or '\uFF0D' or '\uFF20'
            ? "'" + text
            : text;

    private static string Phone(string? number)
    {
        if (string.IsNullOrWhiteSpace(number))
        {
            return string.Empty;
        }

        var digits = number.Trim().TrimStart('+');
        return digits.Length == 12 && digits.StartsWith("20", StringComparison.Ordinal) && digits.All(char.IsAsciiDigit)
            ? $"{digits[..2]} {digits[2..4]} {digits[4..8]} {digits[8..]}"
            : Text(digits);
    }
}
