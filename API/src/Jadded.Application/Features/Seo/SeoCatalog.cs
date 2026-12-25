using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Categories;
using Jadded.Domain.Geo;

namespace Jadded.Application.Features.Seo;

/// <summary>The categories and districts that may have a landing page.</summary>
internal static class SeoCatalog
{
    /// <summary>Active categories whose parent, if any, is active too.</summary>
    public static async Task<IReadOnlyList<Category>> CategoriesAsync(IApplicationDBContext db, CancellationToken ct)
    {
        var active = await db.Categories.AsNoTracking().Where(c => c.IsActive).ToListAsync(ct);
        var ids = active.Select(c => c.Id).ToHashSet();
        return active.Where(c => c.ParentId is null || ids.Contains(c.ParentId.Value)).ToList();
    }

    /// <summary>
    /// Active districts of active governorates, one per slug: two governorates may share a slug in the
    /// database, and the governorate shown first owns the URL.
    /// </summary>
    public static async Task<IReadOnlyList<(District District, Governorate Governorate)>> DistrictsAsync(
        IApplicationDBContext db,
        CancellationToken ct)
    {
        var governorates = await db.Governorates.AsNoTracking().Where(g => g.IsActive).ToDictionaryAsync(g => g.Id, ct);
        var districts = await db.Districts.AsNoTracking().Where(d => d.IsActive).ToListAsync(ct);

        return districts
            .Where(d => governorates.ContainsKey(d.GovernorateId))
            .Select(d => (District: d, Governorate: governorates[d.GovernorateId]))
            .OrderBy(x => x.Governorate.DisplayOrder)
            .ThenBy(x => x.Governorate.NameEn, StringComparer.Ordinal)
            .ThenBy(x => x.District.DisplayOrder)
            .DistinctBy(x => x.District.Slug, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }
}
