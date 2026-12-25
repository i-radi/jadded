using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Categories;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;

namespace Jadded.Application.Features.Seo;

public sealed record ResolveSeoSlugsRequest(string? Category, string? District) : IRequest<Response<SeoResolveDto>>;

/// <summary>Turns URL slugs into ids, following a rename. Unknown or inactive is 404.</summary>
public sealed class ResolveSeoSlugsHandler(IApplicationDBContext db, TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ResolveSeoSlugsRequest, Response<SeoResolveDto>>
{
    public async Task<Response<SeoResolveDto>> Handle(ResolveSeoSlugsRequest request, CancellationToken cancellationToken)
    {
        var categorySlug = request.Category?.Trim();
        var districtSlug = request.District?.Trim();
        if (string.IsNullOrEmpty(categorySlug) && string.IsNullOrEmpty(districtSlug))
        {
            return UnprocessableEntity<SeoResolveDto>("Give a category, a district, or both.", ApiErrorCodes.ValidationError);
        }

        Category? category = null;
        if (!string.IsNullOrEmpty(categorySlug))
        {
            var categories = await SeoCatalog.CategoriesAsync(db, cancellationToken);
            category = categories.FirstOrDefault(c => Same(c.Slug, categorySlug));
            if (category is null)
            {
                var renamed = await RenamedAsync(SlugRedirect.Category, categorySlug, cancellationToken);
                category = categories.FirstOrDefault(c => c.Id == renamed);
            }

            if (category is null)
            {
                return NotFound<SeoResolveDto>("Category not found.", ApiErrorCodes.CategoryNotFound);
            }
        }

        District? district = null;
        if (!string.IsNullOrEmpty(districtSlug))
        {
            var districts = (await SeoCatalog.DistrictsAsync(db, cancellationToken)).Select(x => x.District).ToList();
            district = districts.Find(d => Same(d.Slug, districtSlug));
            if (district is null)
            {
                var renamed = await RenamedAsync(SlugRedirect.District, districtSlug, cancellationToken);
                district = districts.Find(d => d.Id == renamed);
            }

            if (district is null)
            {
                return NotFound<SeoResolveDto>("District not found.", ApiErrorCodes.DistrictNotFound);
            }
        }

        var listings = PublicListingQueries.Visible(db, timeProvider.GetUtcNow().UtcDateTime);
        if (category is not null)
        {
            var categoryId = category.Id;
            listings = listings.Where(l => l.CategoryId == categoryId
                                           || db.Categories.Any(c => c.Id == l.CategoryId && c.ParentId == categoryId));
        }

        if (district is not null)
        {
            var districtId = district.Id;
            listings = listings.Where(l => l.DistrictId == districtId);
        }
        else
        {
            // Without a district the page shows the default feed, so it counts that scope only.
            var scope = (await PublicListingQueries.DefaultGovernorateAsync(db, cancellationToken))?.Id;
            listings = listings.Where(l => l.GovernorateId == scope);
        }

        return Success(new SeoResolveDto(
            category?.Id,
            category?.NameAr,
            category?.NameEn,
            district?.Id,
            district?.NameAr,
            district?.NameEn,
            category?.Slug,
            district?.Slug,
            await listings.CountAsync(cancellationToken)));
    }

    private static bool Same(string left, string right) => string.Equals(left, right, StringComparison.OrdinalIgnoreCase);

    private async Task<Guid?> RenamedAsync(string entityType, string slug, CancellationToken ct)
    {
        var lowered = slug.ToLowerInvariant();
#pragma warning disable CA1304, CA1311, CA1862
        return await db.SlugRedirects
            .AsNoTracking()
            .Where(r => r.EntityType == entityType && r.OldSlug.ToLower() == lowered)
            .Select(r => (Guid?)r.EntityId)
            .FirstOrDefaultAsync(ct);
#pragma warning restore CA1304, CA1311, CA1862
    }
}
