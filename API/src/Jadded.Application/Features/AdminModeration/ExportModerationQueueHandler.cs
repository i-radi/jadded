using MediatR;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;

namespace Jadded.Application.Features.AdminModeration;

public sealed record ExportModerationQueueRequest(ListModerationQueuePagedRequest List) : IRequest<Response<CsvFile>>;

public sealed class ExportModerationQueueHandler(IApplicationDBContext db, IAppSettingsStore settings, CsvExporter exporter, TimeProvider timeProvider)
    : IRequestHandler<ExportModerationQueueRequest, Response<CsvFile>>
{
    private static readonly CsvColumn<ModerationQueueItemDto>[] Columns =
    [
        new("Listing id", "معرّف الإعلان", x => x.Id),
        new("Title", "العنوان", x => x.Title),
        new("Seller id", "معرّف البائع", x => x.SellerId),
        new("Seller", "البائع", x => x.SellerName),
        new("Account type", "نوع الحساب", x => x.SellerAccountType),
        new("Price (EGP)", "السعر (جنيه)", x => x.PriceEgp),
        new("Condition", "الحالة", x => x.Condition),
        new("Status", "حالة الإعلان", x => x.Status),
        new("Category", "القسم", x => x.CategoryNameEn),
        new("Category (Arabic)", "القسم بالعربية", x => x.CategoryNameAr),
        new("Governorate", "المحافظة", x => x.GovernorateNameAr),
        new("District", "المنطقة", x => x.DistrictNameAr),
        new("Created at", "تاريخ الإنشاء", x => x.CreatedAt),
        new("Waiting since", "في الانتظار منذ", x => x.ReviewEnteredAt),
    ];

    public async Task<Response<CsvFile>> Handle(ExportModerationQueueRequest request, CancellationToken cancellationToken)
    {
        var paidPlansEnabled = await settings.IsPaidPlansEnabledAsync(cancellationToken);
        var list = request.List with { Page = 1, PageSize = CsvExporter.MaxRows + 1 };
        var query = ListModerationQueuePagedHandler.BuildFilteredQuery(db, list, timeProvider.GetUtcNow().UtcDateTime, paidPlansEnabled);
        return await exporter.ExportAsync(
            "moderation",
            ListModerationQueuePagedHandler.BuildPageQuery(db, query, list),
            Columns,
            new { request.List.Search, request.List.SortBy, request.List.SortDir, request.List.Filters },
            cancellationToken);
    }
}
