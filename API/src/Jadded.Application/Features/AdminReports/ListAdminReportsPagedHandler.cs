using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.AdminReports;

public sealed record ListAdminReportsPagedRequest(
    int Page,
    int PageSize,
    string? Search,
    string? SortBy,
    string? SortDir,
    IReadOnlyList<ColumnFilterRule>? Filters)
    : IRequest<Response<PagedResult<AdminReportSummaryDto>>>, IDataTablePagedRequest;

public sealed class ListAdminReportsPagedRequestValidator : AbstractValidator<ListAdminReportsPagedRequest>
{
    public ListAdminReportsPagedRequestValidator()
    {
        this.AddOffsetPagingRules();
    }
}

public sealed class ListAdminReportsPagedHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<ListAdminReportsPagedRequest, Response<PagedResult<AdminReportSummaryDto>>>
{
    public async Task<Response<PagedResult<AdminReportSummaryDto>>> Handle(
        ListAdminReportsPagedRequest request,
        CancellationToken cancellationToken)
    {
        var projected = from r in db.ListingReports.AsNoTracking()
                        join l in db.Listings.AsNoTracking() on r.ListingId equals l.Id
                        select new AdminReportSummaryDto(
                            r.Id,
                            r.ListingId,
                            l.Title,
                            l.Status,
                            l.PriceEgp,
                            l.SellerId,
                            db.Users.Where(u => u.Id == l.SellerId).Select(u => u.FullName).FirstOrDefault() ?? string.Empty,
                            r.ReporterId,
                            db.Users.Where(u => u.Id == r.ReporterId).Select(u => u.FullName).FirstOrDefault() ?? string.Empty,
                            r.Reason,
                            r.Details,
                            r.Status,
                            db.ListingReports.Count(o => o.ListingId == r.ListingId && o.Status == ListingReportStatuses.Open),
                            r.ResolvedBy,
                            r.ResolvedAt,
                            r.ResolutionNote,
                            r.CreatedAt);

        var query = AdminReportDataTableMap.Instance.Apply(projected, request);

        if (string.IsNullOrWhiteSpace(request.SortBy))
        {
            query = query.OrderByDescending(x => x.CreatedAt);
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var items = await query
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToListAsync(cancellationToken);

        return Success(new PagedResult<AdminReportSummaryDto>(items, request.Page, request.PageSize, totalCount));
    }
}
