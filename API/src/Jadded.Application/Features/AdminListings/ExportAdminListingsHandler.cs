using MediatR;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.AdminListings;

public sealed record ExportAdminListingsRequest(ListAdminListingsPagedRequest List) : IRequest<Response<CsvFile>>;

public sealed class ExportAdminListingsHandler(IApplicationDBContext db, CsvExporter exporter, TimeProvider timeProvider)
    : IRequestHandler<ExportAdminListingsRequest, Response<CsvFile>>
{
    private static readonly CsvColumn<AdminListingSummaryDto>[] Columns =
    [
        new("Listing id", "معرّف الإعلان", x => x.Id),
        new("Title", "العنوان", x => x.Title),
        new("Price (EGP)", "السعر (جنيه)", x => x.PriceEgp),
        new("Status", "الحالة", x => x.Status),
        new("Seller id", "معرّف البائع", x => x.SellerId),
        new("Seller", "البائع", x => x.SellerName),
        new("Seller email", "بريد البائع", x => x.SellerEmail),
        new("Open reports", "بلاغات مفتوحة", x => x.OpenReportsCount),
        new("Approved at", "تاريخ القبول", x => x.ApprovedAt),
        new("Expires at", "تاريخ الانتهاء", x => x.ExpiresAt),
        new("Created at", "تاريخ الإنشاء", x => x.CreatedAt),
    ];

    public Task<Response<CsvFile>> Handle(ExportAdminListingsRequest request, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var list = request.List with { Page = 1, PageSize = CsvExporter.MaxRows + 1 };
        var query = ListAdminListingsPagedHandler.BuildFilteredQuery(db, list, now);
        return exporter.ExportAsync(
            "listings",
            ListAdminListingsPagedHandler.BuildPageQuery(db, query, list, now),
            Columns,
            new { request.List.Status, request.List.Search, request.List.SortBy, request.List.SortDir, request.List.Filters },
            cancellationToken);
    }
}
