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
        var query = BuildFilteredQuery(db, request);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await BuildPageQuery(db, query, request).ToListAsync(cancellationToken);

        return Success(new PagedResult<AdminReportSummaryDto>(items, request.Page, request.PageSize, totalCount));
    }

    internal static IQueryable<ListingReport> BuildFilteredQuery(
        IApplicationDBContext db,
        ListAdminReportsPagedRequest request)
    {
        var baseReports = db.ListingReports
            .AsNoTracking()
            .Where(r => db.Listings.Any(l => l.Id == r.ListingId));

        var query = AdminReportDataTableMap.Instance.Apply(baseReports, request);

        if (string.IsNullOrWhiteSpace(request.SortBy))
        {
            query = query.OrderByDescending(x => x.CreatedAt);
        }

        return query;
    }

    internal static IQueryable<AdminReportSummaryDto> BuildPageQuery(
        IApplicationDBContext db,
        IQueryable<ListingReport> query,
        ListAdminReportsPagedRequest request) =>
        query
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .Select(r => new AdminReportSummaryDto(
                r.Id,
                r.ListingId,
                db.Listings.Where(l => l.Id == r.ListingId).Select(l => l.Title).FirstOrDefault() ?? string.Empty,
                db.Listings.Where(l => l.Id == r.ListingId).Select(l => l.Status).FirstOrDefault() ?? string.Empty,
                db.Listings.Where(l => l.Id == r.ListingId).Select(l => l.PriceEgp).FirstOrDefault(),
                db.Listings.Where(l => l.Id == r.ListingId).Select(l => l.SellerId).FirstOrDefault(),
                db.Listings
                    .Where(l => l.Id == r.ListingId)
                    .Join(db.Users, l => l.SellerId, u => u.Id, (_, u) => u.FullName)
                    .FirstOrDefault() ?? string.Empty,
                r.ReporterId,
                db.Users.Where(u => u.Id == r.ReporterId).Select(u => u.FullName).FirstOrDefault() ?? string.Empty,
                r.Reason,
                r.Details,
                r.Status,
                db.ListingReports.Count(o => o.ListingId == r.ListingId && o.Status == ListingReportStatuses.Open),
                r.ResolvedBy,
                r.ResolvedAt,
                r.ResolutionNote,
                r.CreatedAt));
}
