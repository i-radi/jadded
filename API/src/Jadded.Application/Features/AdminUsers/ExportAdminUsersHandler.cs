using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.AdminUsers;

public sealed record ExportAdminUsersRequest(ListAdminUsersPagedRequest List) : IRequest<Response<CsvFile>>;

public sealed class ExportAdminUsersHandler(IApplicationDBContext db, CsvExporter exporter)
    : IRequestHandler<ExportAdminUsersRequest, Response<CsvFile>>
{
    private static readonly CsvColumn<User>[] Columns =
    [
        new("Id", "المعرّف", x => x.Id),
        new("Full name", "الاسم", x => x.FullName),
        new("Email", "البريد الإلكتروني", x => x.Email),
        new("Phone", "الهاتف", x => new CsvPhone(x.PhoneNumber)),
        new("Phone verified", "الهاتف مؤكد", x => x.IsPhoneVerified),
        new("Email verified", "البريد مؤكد", x => x.IsEmailVerified),
        new("Role", "الدور", x => x.Role),
        new("Account type", "نوع الحساب", x => x.AccountType),
        new("Showroom name", "اسم المعرض", x => x.ShowroomName),
        new("Verified merchant", "تاجر موثّق", x => x.IsVerifiedMerchant),
        new("Active", "نشط", x => x.IsActive),
        new("Banned", "محظور", x => x.IsBanned),
        new("Ban reason", "سبب الحظر", x => x.BanReason),
        new("Listing limit override", "حد الإعلانات الخاص", x => x.ListingLimitOverride),
        new("Override until", "الحد ساري حتى", x => x.ListingLimitOverrideUntil),
        new("UTM source", "مصدر التسجيل", x => x.SignupUtmSource),
        new("UTM campaign", "الحملة", x => x.SignupUtmCampaign),
        new("Created at", "تاريخ التسجيل", x => x.CreatedAt),
    ];

    public Task<Response<CsvFile>> Handle(ExportAdminUsersRequest request, CancellationToken cancellationToken) =>
        exporter.ExportAsync(
            "users",
            AdminUserDataTableMap.Instance.Apply(db.Users.AsNoTracking(), request.List),
            Columns,
            new { request.List.Search, request.List.SortBy, request.List.SortDir, request.List.Filters },
            cancellationToken);
}
