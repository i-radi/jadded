using MediatR;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.AdminGeo;

public sealed record ExportAdminDistrictsRequest(Guid GovernorateId) : IRequest<Response<CsvFile>>;

public sealed class ExportAdminDistrictsHandler(IApplicationDBContext db, CsvExporter exporter)
    : IRequestHandler<ExportAdminDistrictsRequest, Response<CsvFile>>
{
    private static readonly CsvColumn<AdminDistrictSummaryDto>[] Columns =
    [
        new("Id", "المعرّف", x => x.Id),
        new("Governorate id", "معرّف المحافظة", x => x.GovernorateId),
        new("Name (Arabic)", "الاسم بالعربية", x => x.NameAr),
        new("Name (English)", "الاسم بالإنجليزية", x => x.NameEn),
        new("Slug", "المسار", x => x.Slug),
        new("Latitude", "خط العرض", x => x.Latitude),
        new("Longitude", "خط الطول", x => x.Longitude),
        new("Active", "نشطة", x => x.IsActive),
        new("Display order", "الترتيب", x => x.DisplayOrder),
        new("Waitlist", "قائمة الانتظار", x => x.WaitlistCount),
    ];

    public Task<Response<CsvFile>> Handle(ExportAdminDistrictsRequest request, CancellationToken cancellationToken) =>
        exporter.ExportAsync(
            "districts",
            ListAdminDistrictsHandler.BuildQuery(db, request.GovernorateId),
            Columns,
            new { request.GovernorateId },
            cancellationToken);
}
