using MediatR;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.AdminCategories;

public sealed record ExportAdminCategoriesRequest(ListAdminCategoriesPagedRequest List) : IRequest<Response<CsvFile>>;

public sealed class ExportAdminCategoriesHandler(IApplicationDBContext db, CsvExporter exporter)
    : IRequestHandler<ExportAdminCategoriesRequest, Response<CsvFile>>
{
    private static readonly CsvColumn<AdminCategoryQueryRow>[] Columns =
    [
        new("Id", "المعرّف", x => x.Id),
        new("Parent id", "معرّف القسم الرئيسي", x => x.ParentId),
        new("Parent", "القسم الرئيسي", x => x.ParentNameAr),
        new("Name (Arabic)", "الاسم بالعربية", x => x.NameAr),
        new("Name (English)", "الاسم بالإنجليزية", x => x.NameEn),
        new("Slug", "المسار", x => x.Slug),
        new("Minimum price (EGP)", "أقل سعر (جنيه)", x => x.MinAllowedPriceEgp),
        new("Auto-approve up to (EGP)", "قبول تلقائي حتى (جنيه)", x => x.AutoApproveMaxPriceEgp),
        new("Always reviewed", "مراجعة دائمة", x => x.ForceAdminReview),
        new("Active", "نشط", x => x.IsActive),
        new("Display order", "الترتيب", x => x.DisplayOrder),
        new("Subcategories", "الأقسام الفرعية", x => x.ChildCount),
    ];

    public Task<Response<CsvFile>> Handle(ExportAdminCategoriesRequest request, CancellationToken cancellationToken) =>
        exporter.ExportAsync(
            "categories",
            ListAdminCategoriesPagedHandler.BuildQuery(db, request.List),
            Columns,
            new { request.List.Search, request.List.SortBy, request.List.SortDir, request.List.Filters, request.List.ParentId },
            cancellationToken);
}
