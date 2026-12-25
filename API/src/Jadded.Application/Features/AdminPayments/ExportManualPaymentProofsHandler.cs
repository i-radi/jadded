using MediatR;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.AdminPayments;

public sealed record ExportManualPaymentProofsRequest(ListManualPaymentProofsPagedRequest List) : IRequest<Response<CsvFile>>;

public sealed class ExportManualPaymentProofsHandler(IApplicationDBContext db, CsvExporter exporter)
    : IRequestHandler<ExportManualPaymentProofsRequest, Response<CsvFile>>
{
    private static readonly CsvColumn<AdminManualPaymentProofDto>[] Columns =
    [
        new("Proof id", "معرّف الإثبات", x => x.Id),
        new("User id", "معرّف المستخدم", x => x.UserId),
        new("User", "المستخدم", x => x.UserName),
        new("Email", "البريد الإلكتروني", x => x.UserEmail),
        new("Phone", "الهاتف", x => new CsvPhone(x.UserPhone)),
        new("Plan", "الباقة", x => x.PlanCode),
        new("Method", "طريقة الدفع", x => x.Method),
        new("Amount (EGP)", "المبلغ (جنيه)", x => x.AmountEgp),
        new("Reference", "الرقم المرجعي", x => x.ReferenceNumber),
        new("Status", "الحالة", x => x.Status),
        new("Admin note", "ملاحظة المشرف", x => x.AdminNote),
        new("Reviewed at", "تاريخ المراجعة", x => x.ReviewedAt),
        new("Created at", "تاريخ الإرسال", x => x.CreatedAt),
    ];

    public Task<Response<CsvFile>> Handle(ExportManualPaymentProofsRequest request, CancellationToken cancellationToken)
    {
        var list = request.List with { Page = 1, PageSize = CsvExporter.MaxRows + 1 };
        var query = ListManualPaymentProofsPagedHandler.BuildFilteredQuery(db, list);
        return exporter.ExportAsync(
            "payment-proofs",
            ListManualPaymentProofsPagedHandler.BuildPageQuery(db, query, list),
            Columns,
            new { request.List.Status, request.List.Search },
            cancellationToken);
    }
}
