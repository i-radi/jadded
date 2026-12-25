using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.Listings;

internal static class ListingSearch
{
    private const string Escape = "\\";

    public static IQueryable<Listing> Apply(IApplicationDBContext db, IQueryable<Listing> query, string? search)
    {
        var words = ArabicSearchText.QueryWords(search);
        if (words.Count == 0)
        {
            return query;
        }

        // The column is filled by database triggers, which the in-memory test provider does not have.
        if (db is DbContext context && !context.Database.IsRelational())
        {
            var matching = InMemoryMatches(db, query, words);
            return query.Where(l => matching.Contains(l.Id));
        }

        foreach (var word in words)
        {
            var pattern = $"%{EscapeLike(word)}%";
            query = query.Where(l => EF.Functions.Like(l.SearchText, pattern, Escape));
        }

        return query;
    }

    private static string EscapeLike(string word) =>
        word.Replace(Escape, Escape + Escape, StringComparison.Ordinal)
            .Replace("%", Escape + "%", StringComparison.Ordinal)
            .Replace("_", Escape + "_", StringComparison.Ordinal);

    private static List<Guid> InMemoryMatches(IApplicationDBContext db, IQueryable<Listing> query, IReadOnlyList<string> words)
    {
        var categories = db.Categories.AsNoTracking().ToDictionary(c => c.Id);
        return query
            .Select(l => new { l.Id, l.Title, l.Description, l.AttributesJson, l.CategoryId })
            .AsEnumerable()
            .Where(l =>
            {
                var category = categories.GetValueOrDefault(l.CategoryId);
                var parent = category?.ParentId is { } parentId ? categories.GetValueOrDefault(parentId) : null;
                var text = ArabicSearchText.Normalize(string.Join(' ', new[]
                {
                    l.Title, l.Description, Attribute(l.AttributesJson, "brand"), Attribute(l.AttributesJson, "brandOrMaterial"),
                    category?.NameAr, category?.NameEn, parent?.NameAr, parent?.NameEn,
                }.Where(part => part is not null)));
                return words.All(word => text.Contains(word, StringComparison.Ordinal));
            })
            .Select(l => l.Id)
            .ToList();
    }

    private static string? Attribute(string json, string name)
    {
        using var document = JsonDocument.Parse(string.IsNullOrWhiteSpace(json) ? "{}" : json);
        return document.RootElement.ValueKind == JsonValueKind.Object && document.RootElement.TryGetProperty(name, out var value)
            ? value.ToString()
            : null;
    }
}
