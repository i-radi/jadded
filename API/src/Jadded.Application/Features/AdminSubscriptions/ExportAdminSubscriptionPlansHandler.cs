using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.AdminSubscriptions;

public sealed record ExportAdminSubscriptionPlansRequest : IRequest<Response<CsvFile>>;

public sealed class ExportAdminSubscriptionPlansHandler(IApplicationDBContext db, CsvExporter exporter)
    : IRequestHandler<ExportAdminSubscriptionPlansRequest, Response<CsvFile>>
{
    private static readonly CsvColumn<SubscriptionPlan>[] Columns =
    [
        new("Id", "المعرّف", x => x.Id),
        new("Code", "الرمز", x => x.Code),
        new("Name (Arabic)", "الاسم بالعربية", x => x.NameAr),
        new("Name (English)", "الاسم بالإنجليزية", x => x.NameEn),
        new("Active listings limit", "حد الإعلانات", x => x.MaxActiveListings),
        new("Duration (days)", "المدة (يوم)", x => x.ListingDurationDays),
        new("Monthly price (EGP)", "السعر الشهري (جنيه)", x => x.MonthlyPriceEgp),
        new("Priority", "الأولوية", x => x.PriorityWeight),
        new("Boosts per month", "التمييز شهريًا", x => x.FeaturedBoostsPerMonth),
        new("Active", "نشطة", x => x.IsActive),
    ];

    public Task<Response<CsvFile>> Handle(ExportAdminSubscriptionPlansRequest request, CancellationToken cancellationToken) =>
        exporter.ExportAsync(
            "plans",
            db.SubscriptionPlans.AsNoTracking().OrderBy(p => p.MonthlyPriceEgp).ThenBy(p => p.PriorityWeight),
            Columns,
            new { },
            cancellationToken);
}
