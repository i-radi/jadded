using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Blocks;

public sealed record ListBlockedUsersRequest(int Page = 1, int PageSize = 20)
    : IRequest<Response<PagedResult<BlockedUserDto>>>;

public sealed class ListBlockedUsersHandler(IApplicationDBContext db, ICurrentUser currentUser)
    : ResponseHandler, IRequestHandler<ListBlockedUsersRequest, Response<PagedResult<BlockedUserDto>>>
{
    public const int MaxPageSize = 50;

    public async Task<Response<PagedResult<BlockedUserDto>>> Handle(
        ListBlockedUsersRequest request,
        CancellationToken cancellationToken)
    {
        if (request.Page < 1 || request.PageSize is < 1 or > MaxPageSize)
        {
            return UnprocessableEntity<PagedResult<BlockedUserDto>>(
                $"Page must be at least 1 and PageSize between 1 and {MaxPageSize}.",
                ApiErrorCodes.ValidationError);
        }

        var userId = currentUser.Id;
        var blocked =
            from block in db.UserBlocks.AsNoTracking()
            join user in db.Users.AsNoTracking() on block.BlockedId equals user.Id
            where block.BlockerId == userId
            select new
            {
                block.BlockedId,
                block.CreatedAt,
                user.FullName,
                user.ShowroomName,
                user.AccountType,
                user.AvatarUrl,
            };

        var totalCount = await blocked.CountAsync(cancellationToken);
        var rows = await blocked
            .OrderByDescending(x => x.CreatedAt)
            .ThenBy(x => x.BlockedId)
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToListAsync(cancellationToken);

        var items = rows
            .Select(x => new BlockedUserDto(
                x.BlockedId,
                x.AccountType == UserAccountTypes.Merchant && !string.IsNullOrWhiteSpace(x.ShowroomName)
                    ? x.ShowroomName
                    : x.FullName,
                x.AvatarUrl,
                x.CreatedAt))
            .ToList();

        return Success(new PagedResult<BlockedUserDto>(items, request.Page, request.PageSize, totalCount));
    }
}
