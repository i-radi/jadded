using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Blocks;

public sealed record BlockUserRequest(Guid UserId) : IRequest<Response<BlockStatusDto>>, ITransactionalRequest;

public sealed class BlockUserHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IPessimisticLockService lockService,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<BlockUserRequest, Response<BlockStatusDto>>
{
    public const int MaxBlocks = 500;

    public async Task<Response<BlockStatusDto>> Handle(BlockUserRequest request, CancellationToken cancellationToken)
    {
        var blockerId = currentUser.Id;
        if (request.UserId == blockerId)
        {
            return Conflict<BlockStatusDto>("You cannot block yourself.", ApiErrorCodes.CannotBlockSelf);
        }

        // Deleted accounts are hidden by the query filter; banned ones can be blocked.
        var target = await db.Users.AsNoTracking()
            .Where(u => u.Id == request.UserId)
            .Select(u => new { u.Role })
            .FirstOrDefaultAsync(cancellationToken);
        if (target is null)
        {
            return NotFound<BlockStatusDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (target.Role == UserRoles.Admin)
        {
            return Conflict<BlockStatusDto>("This account cannot be blocked.", ApiErrorCodes.CannotBlockAdmin);
        }

        // Serialised per blocker, so two requests can neither insert twice nor pass the limit together.
        await lockService.AcquireAdvisoryLockAsync(LockKeys.UserBlocks(blockerId), cancellationToken);

        if (await db.HasBlockedAsync(blockerId, request.UserId, cancellationToken))
        {
            return Success(new BlockStatusDto(request.UserId, true));
        }

        if (await db.UserBlocks.CountAsync(x => x.BlockerId == blockerId, cancellationToken) >= MaxBlocks)
        {
            return Conflict<BlockStatusDto>(
                $"You can block at most {MaxBlocks} users.",
                ApiErrorCodes.BlockLimitReached);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        db.UserBlocks.Add(new UserBlock
        {
            BlockerId = blockerId,
            BlockedId = request.UserId,
            CreatedAt = now,
            UpdatedAt = now,
        });
        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = blockerId,
            Action = "USER_BLOCKED",
            Target = $"user:{request.UserId}",
            CreatedAt = now,
            UpdatedAt = now,
        });
        await db.SaveChangesAsync(cancellationToken);

        return Success(new BlockStatusDto(request.UserId, true));
    }
}
