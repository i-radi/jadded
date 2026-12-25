using MediatR;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.AdminAudit;

public sealed record ExportAdminAuditRequest(AuditFilter Filter) : IRequest<Response<CsvFile>>;

public sealed class ExportAdminAuditHandler(IApplicationDBContext db, CsvExporter exporter)
    : ResponseHandler, IRequestHandler<ExportAdminAuditRequest, Response<CsvFile>>
{
    private sealed record Row(
        DateTime CreatedAt,
        Guid ActorId,
        string? ActorName,
        string? ActorEmail,
        string Action,
        string? Target,
        string? Details,
        string? OldValue,
        string? NewValue,
        string? Reason);

    private static readonly CsvColumn<Row>[] Columns =
    [
        new("Date", "التاريخ", x => x.CreatedAt),
        new("Actor id", "معرّف المنفّذ", x => x.ActorId),
        new("Actor", "المنفّذ", x => x.ActorName),
        new("Actor email", "بريد المنفّذ", x => x.ActorEmail),
        new("Action", "الإجراء", x => x.Action),
        new("Entity", "العنصر", x => x.Target),
        new("Details", "التفاصيل", x => x.Details),
        new("Old value", "القيمة السابقة", x => x.OldValue),
        new("New value", "القيمة الجديدة", x => x.NewValue),
        new("Reason", "السبب", x => x.Reason),
    ];

    public async Task<Response<CsvFile>> Handle(ExportAdminAuditRequest request, CancellationToken cancellationToken)
    {
        if (!AdminAuditMapper.IsDate(request.Filter.From) || !AdminAuditMapper.IsDate(request.Filter.To))
        {
            return BadRequest<CsvFile>("Dates must be yyyy-MM-dd.", ApiErrorCodes.ValidationError);
        }

        var rows = AdminAuditMapper.Filter(db, request.Filter)
            .Select(a => new Row(
                a.CreatedAt,
                a.ActorId,
                db.Users.Where(u => u.Id == a.ActorId).Select(u => u.FullName).FirstOrDefault(),
                db.Users.Where(u => u.Id == a.ActorId).Select(u => u.Email).FirstOrDefault(),
                a.Action,
                a.Target,
                a.Details,
                a.OldValue,
                a.NewValue,
                a.Reason));

        return await exporter.ExportAsync("audit", rows, Columns, request.Filter, cancellationToken);
    }
}
