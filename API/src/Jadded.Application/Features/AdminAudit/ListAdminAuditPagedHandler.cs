using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.AdminAudit;

public sealed record ListAdminAuditPagedRequest(int Page, int PageSize, AuditFilter Filter)
    : IRequest<Response<PagedResult<AdminAuditEntryDto>>>, IPagedRequest;

public sealed class ListAdminAuditPagedRequestValidator : AbstractValidator<ListAdminAuditPagedRequest>
{
    public ListAdminAuditPagedRequestValidator()
    {
        this.AddOffsetPagingRules();
        RuleFor(x => x.Filter.From).Must(AdminAuditMapper.IsDate)
            .WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("From must be a date (yyyy-MM-dd).");
        RuleFor(x => x.Filter.To).Must(AdminAuditMapper.IsDate)
            .WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("To must be a date (yyyy-MM-dd).");
    }
}

public sealed class ListAdminAuditPagedHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<ListAdminAuditPagedRequest, Response<PagedResult<AdminAuditEntryDto>>>
{
    public async Task<Response<PagedResult<AdminAuditEntryDto>>> Handle(
        ListAdminAuditPagedRequest request,
        CancellationToken cancellationToken)
    {
        var query = AdminAuditMapper.Filter(db, request.Filter);
        var total = await query.CountAsync(cancellationToken);
        var rows = await query
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToListAsync(cancellationToken);
        var items = await AdminAuditMapper.ToDtosAsync(db, rows, cancellationToken);

        return Success(new PagedResult<AdminAuditEntryDto>(items, request.Page, request.PageSize, total));
    }
}
