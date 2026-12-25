using System.Text;

namespace Jadded.Application.Common;

/// <summary>
/// Search spelling rules (STORY-061). <see cref="Normalize"/> must give the same output as the SQL function
/// <c>public.jadded_normalize</c> of migration 0026.
/// </summary>
public static class ArabicSearchText
{
    public const int MaxWords = 6;
    private const int MinStemLength = 3;

    private static readonly (string From, string To)[] Rewrites =
    [
        ("تلاج", "ثلاج"),
        ("اتاث", "اثاث"),
        ("تليفزيون", "تلفزيون"),
        ("تلفيزيون", "تلفزيون"),
        ("بوتجاز", "بوتاجاز"),
        ("ميكرويف", "ميكروويف"),
        ("مكرويف", "ميكروويف"),
        ("مكروويف", "ميكروويف"),
    ];

    private static readonly string[] Articles = ["وال", "بال", "ال"];

    public static string Normalize(string? text)
    {
        if (string.IsNullOrEmpty(text))
        {
            return string.Empty;
        }

        var result = new StringBuilder(text.Length);
        var pendingSpace = false;
#pragma warning disable CA1308 // Lower case is what is stored and searched.
        foreach (var raw in text.ToLowerInvariant())
#pragma warning restore CA1308
        {
            if (IsDropped(raw))
            {
                continue;
            }

            if (IsSpace(raw))
            {
                pendingSpace = result.Length > 0;
                continue;
            }

            if (pendingSpace)
            {
                result.Append(' ');
                pendingSpace = false;
            }

            result.Append(Fold(raw));
        }

        var normalized = result.ToString();
        foreach (var (from, to) in Rewrites)
        {
            normalized = normalized.Replace(from, to, StringComparison.Ordinal);
        }

        return normalized;
    }

    /// <summary>The words a search must all match. Empty means no search filter.</summary>
    public static IReadOnlyList<string> QueryWords(string? search) =>
        [.. Normalize(search)
            .Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Take(MaxWords)
            .Select(StripArticle)];

    private static string StripArticle(string word)
    {
        var article = Articles.FirstOrDefault(a =>
            word.StartsWith(a, StringComparison.Ordinal) && word.Length - a.Length >= MinStemLength);
        return article is null ? word : word[article.Length..];
    }

    private static bool IsDropped(char c) =>
        c is (>= '\u0610' and <= '\u061A') or (>= '\u064B' and <= '\u065F') or '\u0670'
            or (>= '\u06D6' and <= '\u06ED') or '\u0640' or (>= '\u200B' and <= '\u200F');

    private static bool IsSpace(char c) =>
        c is (>= '\u0009' and <= '\u000D') or ' ' or '\u0085' or '\u00A0' or '\u1680' or (>= '\u2000' and <= '\u200A')
            or '\u2028' or '\u2029' or '\u202F' or '\u205F' or '\u3000';

    private static char Fold(char c) =>
        c switch
        {
            '\u0623' or '\u0625' or '\u0622' or '\u0671' => '\u0627',
            '\u0649' or '\u06CC' or '\u0626' => '\u064A',
            '\u0629' => '\u0647',
            '\u0624' => '\u0648',
            '\u06A9' => '\u0643',
            >= '\u0660' and <= '\u0669' => (char)('0' + (c - '\u0660')),
            >= '\u06F0' and <= '\u06F9' => (char)('0' + (c - '\u06F0')),
            _ => c,
        };
}
