using MediatR;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.AdminGeo;

public sealed record ExportAdminGovernoratesRequest(ListAdminGovernoratesPagedRequest List) : IRequest<Response<CsvFile>>;

public sealed class ExportAdminGovernoratesHandler(IApplicationDBContext db, CsvExporter exporter)
    : IRequestHandler<ExportAdminGovernoratesRequest, Response<CsvFile>>
{
    private static readonly CsvColumn<AdminGovernorateQueryRow>[] Columns =
    [
        new("Id", "المعرّف", x => x.Id),
        new("Name (Arabic)", "الاسم بالعربية", x => x.NameAr),
        new("Name (English)", "الاسم بالإنجليزية", x => x.NameEn),
        new("Slug", "المسار", x => x.Slug),
        new("Latitude", "خط العرض", x => x.Latitude),
        new("Longitude", "خط الطول", x => x.Longitude),
        new("Active", "نشطة", x => x.IsActive),
        new("Display order", "الترتيب", x => x.DisplayOrder),
        new("Districts", "المناطق", x => x.DistrictCount),
        new("Active districts", "المناطق النشطة", x => x.ActiveDistrictCount),
        new("Waitlist", "قائمة الانتظار", x => x.WaitlistCount),
    ];

    public Task<Response<CsvFile>> Handle(ExportAdminGovernoratesRequest request, CancellationToken cancellationToken) =>
        exporter.ExportAsync(
            "governorates",
            ListAdminGovernoratesPagedHandler.BuildQuery(db, request.List),
            Columns,
            new { request.List.Search, request.List.SortBy, request.List.SortDir, request.List.Filters },
            cancellationToken);
}
