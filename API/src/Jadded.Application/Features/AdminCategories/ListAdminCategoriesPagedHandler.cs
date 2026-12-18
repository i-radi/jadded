using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.AdminCategories;

public sealed record ListAdminCategoriesPagedRequest(
    int Page,
    int PageSize,
    string? Search,
    string? SortBy,
    string? SortDir,
    IReadOnlyList<ColumnFilterRule>? Filters,
    Guid? ParentId = null)
    : IRequest<Response<PagedResult<AdminCategorySummaryDto>>>, IDataTablePagedRequest;

public sealed class ListAdminCategoriesPagedRequestValidator : AbstractValidator<ListAdminCategoriesPagedRequest>
{
    public ListAdminCategoriesPagedRequestValidator()
    {
        this.AddOffsetPagingRules();
    }
}

public sealed class ListAdminCategoriesPagedHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<ListAdminCategoriesPagedRequest, Response<PagedResult<AdminCategorySummaryDto>>>
{
    public async Task<Response<PagedResult<AdminCategorySummaryDto>>> Handle(
        ListAdminCategoriesPagedRequest request,
        CancellationToken cancellationToken)
    {
        var baseQuery = db.Categories.AsNoTracking();
        if (request.ParentId.HasValue)
        {
            baseQuery = baseQuery.Where(c => c.ParentId == request.ParentId.Value);
        }

        var projected = baseQuery.Select(c => new AdminCategorySummaryDto(
            c.Id,
            c.ParentId,
            c.ParentId.HasValue
                ? db.Categories.Where(p => p.Id == c.ParentId.Value).Select(p => p.NameAr).FirstOrDefault()
                : null,
            c.ParentId.HasValue
                ? db.Categories.Where(p => p.Id == c.ParentId.Value).Select(p => p.NameEn).FirstOrDefault()
                : null,
            c.ParentId == null,
            c.NameAr,
            c.NameEn,
            c.Slug,
            c.Icon,
            c.AttributeSchemaJson,
            c.MinAllowedPriceEgp,
            c.AutoApproveMaxPriceEgp,
            c.ForceAdminReview,
            c.IsActive,
            c.DisplayOrder,
            db.Categories.Count(child => child.ParentId == c.Id)));

        var query = AdminCategoryDataTableMap.Instance.Apply(projected, request);

        if (string.IsNullOrWhiteSpace(request.SortBy))
        {
            query = query
                .OrderBy(x => x.ParentId != null)
                .ThenBy(x => x.DisplayOrder)
                .ThenBy(x => x.NameEn);
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var items = await query
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToListAsync(cancellationToken);

        return Success(new PagedResult<AdminCategorySummaryDto>(items, request.Page, request.PageSize, totalCount));
    }
}
