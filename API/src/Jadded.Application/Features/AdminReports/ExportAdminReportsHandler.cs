using MediatR;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.AdminReports;

public sealed record ExportAdminReportsRequest(ListAdminReportsPagedRequest List) : IRequest<Response<CsvFile>>;

public sealed class ExportAdminReportsHandler(IApplicationDBContext db, CsvExporter exporter)
    : IRequestHandler<ExportAdminReportsRequest, Response<CsvFile>>
{
    private static readonly CsvColumn<AdminReportSummaryDto>[] Columns =
    [
        new("Report id", "معرّف البلاغ", x => x.Id),
        new("Listing id", "معرّف الإعلان", x => x.ListingId),
        new("Listing", "الإعلان", x => x.ListingTitle),
        new("Listing status", "حالة الإعلان", x => x.ListingStatus),
        new("Price (EGP)", "السعر (جنيه)", x => x.ListingPriceEgp),
        new("Seller id", "معرّف البائع", x => x.SellerId),
        new("Seller", "البائع", x => x.SellerName),
        new("Reporter id", "معرّف المُبلِّغ", x => x.ReporterId),
        new("Reporter", "المُبلِّغ", x => x.ReporterName),
        new("Reason", "السبب", x => x.Reason),
        new("Details", "التفاصيل", x => x.Details),
        new("Status", "الحالة", x => x.Status),
        new("Open reports", "بلاغات مفتوحة", x => x.OpenReportsCount),
        new("Resolved at", "تاريخ البت", x => x.ResolvedAt),
        new("Resolution note", "ملاحظة البت", x => x.ResolutionNote),
        new("Created at", "تاريخ البلاغ", x => x.CreatedAt),
    ];

    public Task<Response<CsvFile>> Handle(ExportAdminReportsRequest request, CancellationToken cancellationToken)
    {
        var list = request.List with { Page = 1, PageSize = CsvExporter.MaxRows + 1 };
        var query = ListAdminReportsPagedHandler.BuildFilteredQuery(db, list);
        return exporter.ExportAsync(
            "reports",
            ListAdminReportsPagedHandler.BuildPageQuery(db, query, list),
            Columns,
            new { request.List.Search, request.List.SortBy, request.List.SortDir, request.List.Filters },
            cancellationToken);
    }
}
