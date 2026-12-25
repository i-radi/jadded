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
        var query = BuildQuery(db, request);
        var totalCount = await query.CountAsync(cancellationToken);

        var rows = await query
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToListAsync(cancellationToken);

        var items = rows.Select(r => r.ToDto()).ToList();

        return Success(new PagedResult<AdminCategorySummaryDto>(items, request.Page, request.PageSize, totalCount));
    }

    internal static IQueryable<AdminCategoryQueryRow> BuildQuery(
        IApplicationDBContext db,
        ListAdminCategoriesPagedRequest request)
    {
        var baseQuery = db.Categories.AsNoTracking();
        if (request.ParentId.HasValue)
        {
            baseQuery = baseQuery.Where(c => c.ParentId == request.ParentId.Value);
        }

        var projected = baseQuery.Select(c => new AdminCategoryQueryRow
        {
            Id = c.Id,
            ParentId = c.ParentId,
            ParentNameAr = c.ParentId.HasValue
                ? db.Categories.Where(p => p.Id == c.ParentId.Value).Select(p => p.NameAr).FirstOrDefault()
                : null,
            ParentNameEn = c.ParentId.HasValue
                ? db.Categories.Where(p => p.Id == c.ParentId.Value).Select(p => p.NameEn).FirstOrDefault()
                : null,
            IsParent = c.ParentId == null,
            NameAr = c.NameAr,
            NameEn = c.NameEn,
            Slug = c.Slug,
            Icon = c.Icon,
            AttributeSchemaJson = c.AttributeSchemaJson,
            MinAllowedPriceEgp = c.MinAllowedPriceEgp,
            AutoApproveMaxPriceEgp = c.AutoApproveMaxPriceEgp,
            ForceAdminReview = c.ForceAdminReview,
            AllowsVideo = c.AllowsVideo,
            IsActive = c.IsActive,
            DisplayOrder = c.DisplayOrder,
            ChildCount = db.Categories.Count(child => child.ParentId == c.Id),
        });

        var query = AdminCategoryDataTableMap.Instance.Apply(projected, request);

        if (string.IsNullOrWhiteSpace(request.SortBy))
        {
            query = query
                .OrderBy(x => x.ParentId != null)
                .ThenBy(x => x.DisplayOrder)
                .ThenBy(x => x.NameEn);
        }

        return query;
    }
}
