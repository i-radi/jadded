using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Categories;

public sealed record ListCategoriesTreeRequest : IRequest<Response<List<CategoryTreeDto>>>;

public sealed class ListCategoriesTreeHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<ListCategoriesTreeRequest, Response<List<CategoryTreeDto>>>
{
    public async Task<Response<List<CategoryTreeDto>>> Handle(
        ListCategoriesTreeRequest request,
        CancellationToken cancellationToken)
    {
        var activeCategories = await db.Categories
            .AsNoTracking()
            .Where(c => c.IsActive)
            .OrderBy(c => c.DisplayOrder)
            .ThenBy(c => c.NameEn)
            .ToListAsync(cancellationToken);

        var childrenByParent = activeCategories
            .Where(c => c.ParentId.HasValue)
            .GroupBy(c => c.ParentId!.Value)
            .ToDictionary(
                g => g.Key,
                g => g.Select(c => new CategorySubcategoryDto(
                        c.Id,
                        c.ParentId!.Value,
                        c.NameAr,
                        c.NameEn,
                        c.Slug,
                        c.Icon,
                        c.AttributeSchemaJson,
                        c.MinAllowedPriceEgp,
                        c.AutoApproveMaxPriceEgp,
                        c.ForceAdminReview,
                        c.DisplayOrder,
                        c.AllowsVideo))
                    .ToList());

        var tree = activeCategories
            .Where(c => !c.ParentId.HasValue)
            .Select(p => new CategoryTreeDto(
                p.Id,
                p.ParentId,
                p.NameAr,
                p.NameEn,
                p.Slug,
                p.Icon,
                p.AttributeSchemaJson,
                p.MinAllowedPriceEgp,
                p.AutoApproveMaxPriceEgp,
                p.ForceAdminReview,
                p.DisplayOrder,
                childrenByParent.GetValueOrDefault(p.Id, []),
                p.AllowsVideo))
            .ToList();

        return Success(tree);
    }
}
