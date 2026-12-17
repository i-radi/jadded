using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.AdminUsers;

public sealed record ListAdminUsersPagedRequest(
    int Page,
    int PageSize,
    string? Search,
    string? SortBy,
    string? SortDir,
    IReadOnlyList<ColumnFilterRule>? Filters)
    : IRequest<Response<PagedResult<AdminUserSummaryDto>>>, IDataTablePagedRequest;

public sealed class ListAdminUsersPagedRequestValidator : AbstractValidator<ListAdminUsersPagedRequest>
{
    public ListAdminUsersPagedRequestValidator()
    {
        this.AddOffsetPagingRules();
    }
}

public sealed class ListAdminUsersPagedHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<ListAdminUsersPagedRequest, Response<PagedResult<AdminUserSummaryDto>>>
{
    public async Task<Response<PagedResult<AdminUserSummaryDto>>> Handle(
        ListAdminUsersPagedRequest request,
        CancellationToken cancellationToken)
    {
        var query = AdminUserDataTableMap.Instance.Apply(db.Users.AsNoTracking(), request);
        var totalCount = await query.CountAsync(cancellationToken);

        var items = await query
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .Select(x => AdminUserMapper.ToSummary(x))
            .ToListAsync(cancellationToken);

        return Success(new PagedResult<AdminUserSummaryDto>(items, request.Page, request.PageSize, totalCount));
    }
}
