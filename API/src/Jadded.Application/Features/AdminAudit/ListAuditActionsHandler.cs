using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.AdminAudit;

public sealed record ListAuditActionsRequest : IRequest<Response<IReadOnlyList<string>>>;

public sealed class ListAuditActionsHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<ListAuditActionsRequest, Response<IReadOnlyList<string>>>
{
    public async Task<Response<IReadOnlyList<string>>> Handle(
        ListAuditActionsRequest request,
        CancellationToken cancellationToken)
    {
        var actions = await db.AuditLogs
            .AsNoTracking()
            .Select(a => a.Action)
            .Distinct()
            .OrderBy(a => a)
            .ToListAsync(cancellationToken);

        return Success<IReadOnlyList<string>>(actions);
    }
}
