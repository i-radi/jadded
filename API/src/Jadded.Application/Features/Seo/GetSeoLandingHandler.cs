using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;

namespace Jadded.Application.Features.Seo;

public sealed record GetSeoLandingRequest : IRequest<Response<SeoLandingDto>>;

/// <summary>Every landing page with something on it. A parent category counts its subcategories too.</summary>
public sealed class GetSeoLandingHandler(IApplicationDBContext db, TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<GetSeoLandingRequest, Response<SeoLandingDto>>
{
    private sealed record Tally(Guid CategoryId, Guid DistrictId, Guid GovernorateId, int Count, DateTime LastModified);

    public async Task<Response<SeoLandingDto>> Handle(GetSeoLandingRequest request, CancellationToken cancellationToken)
    {
        var tallies = await PublicListingQueries.Visible(db, timeProvider.GetUtcNow().UtcDateTime)
            .GroupBy(l => new { l.CategoryId, l.DistrictId, l.GovernorateId })
            .Select(g => new Tally(g.Key.CategoryId, g.Key.DistrictId, g.Key.GovernorateId, g.Count(), g.Max(l => l.UpdatedAt)))
            .ToListAsync(cancellationToken);

        var categories = await SeoCatalog.CategoriesAsync(db, cancellationToken);
        var districts = await SeoCatalog.DistrictsAsync(db, cancellationToken);

        // A subcategory's listings count for itself and for its parent.
        var parents = await db.Categories.AsNoTracking().ToDictionaryAsync(c => c.Id, c => c.ParentId, cancellationToken);
        var rolled = tallies
            .SelectMany(t => parents.GetValueOrDefault(t.CategoryId) is { } parent
                ? new[] { t, t with { CategoryId = parent } }
                : [t])
            .ToList();

        // A category page shows the default feed, which never leaves the default governorate.
        var scope = (await PublicListingQueries.DefaultGovernorateAsync(db, cancellationToken))?.Id;
        var byCategory = rolled.Where(t => t.GovernorateId == scope).ToLookup(t => t.CategoryId);
        var byDistrict = tallies.ToLookup(t => t.DistrictId);
        var slugOfCategory = categories.ToDictionary(c => c.Id, c => c.Slug);
        var slugOfDistrict = districts.ToDictionary(x => x.District.Id, x => x.District.Slug);

        var categoryDtos = categories
            .Where(c => byCategory.Contains(c.Id))
            .OrderBy(c => c.DisplayOrder)
            .ThenBy(c => c.Slug, StringComparer.Ordinal)
            .Select(c => new SeoCategoryDto(
                c.Id,
                c.Slug,
                c.ParentId is { } parentId ? slugOfCategory.GetValueOrDefault(parentId) : null,
                c.NameAr,
                c.NameEn,
                byCategory[c.Id].Sum(t => t.Count),
                byCategory[c.Id].Max(t => t.LastModified)))
            .ToList();

        var districtDtos = districts
            .Where(x => byDistrict.Contains(x.District.Id))
            .Select(x => new SeoDistrictDto(
                x.District.Id,
                x.District.Slug,
                x.District.NameAr,
                x.District.NameEn,
                byDistrict[x.District.Id].Sum(t => t.Count),
                byDistrict[x.District.Id].Max(t => t.LastModified),
                new SeoGovernorateDto(x.Governorate.Id, x.Governorate.Slug, x.Governorate.NameAr, x.Governorate.NameEn)))
            .ToList();

        var combos = rolled
            .Where(t => slugOfCategory.ContainsKey(t.CategoryId) && slugOfDistrict.ContainsKey(t.DistrictId))
            .GroupBy(t => (t.CategoryId, t.DistrictId))
            .Select(g => new SeoComboDto(
                slugOfCategory[g.Key.CategoryId],
                slugOfDistrict[g.Key.DistrictId],
                g.Sum(t => t.Count),
                g.Max(t => t.LastModified)))
            .OrderBy(c => c.CategorySlug, StringComparer.Ordinal)
            .ThenBy(c => c.DistrictSlug, StringComparer.Ordinal)
            .ToList();

        return Success(new SeoLandingDto(categoryDtos, districtDtos, combos));
    }
}
