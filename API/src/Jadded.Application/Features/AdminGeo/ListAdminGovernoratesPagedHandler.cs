using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.AdminGeo;

public sealed record ListAdminGovernoratesPagedRequest(
    int Page,
    int PageSize,
    string? Search,
    string? SortBy,
    string? SortDir,
    IReadOnlyList<ColumnFilterRule>? Filters)
    : IRequest<Response<PagedResult<AdminGovernorateSummaryDto>>>, IDataTablePagedRequest;

public sealed class ListAdminGovernoratesPagedRequestValidator : AbstractValidator<ListAdminGovernoratesPagedRequest>
{
    public ListAdminGovernoratesPagedRequestValidator()
    {
        this.AddOffsetPagingRules();
    }
}

public sealed class ListAdminGovernoratesPagedHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<ListAdminGovernoratesPagedRequest, Response<PagedResult<AdminGovernorateSummaryDto>>>
{
    public async Task<Response<PagedResult<AdminGovernorateSummaryDto>>> Handle(
        ListAdminGovernoratesPagedRequest request,
        CancellationToken cancellationToken)
    {
        var projected = db.Governorates
            .AsNoTracking()
            .Select(g => new AdminGovernorateSummaryDto(
                g.Id,
                g.NameAr,
                g.NameEn,
                g.Slug,
                g.Latitude,
                g.Longitude,
                g.IsActive,
                g.DisplayOrder,
                g.Districts.Count(),
                g.Districts.Count(d => d.IsActive),
                db.GeoWaitlist.Count(w => w.GovernorateId == g.Id)));

        var query = AdminGovernorateDataTableMap.Instance.Apply(projected, request);

        if (string.IsNullOrWhiteSpace(request.SortBy))
        {
            query = query
                .OrderByDescending(x => x.IsActive)
                .ThenBy(x => x.DisplayOrder)
                .ThenBy(x => x.NameEn);
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var items = await query
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToListAsync(cancellationToken);

        return Success(new PagedResult<AdminGovernorateSummaryDto>(items, request.Page, request.PageSize, totalCount));
    }
}
