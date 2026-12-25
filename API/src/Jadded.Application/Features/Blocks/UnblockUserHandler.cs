using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.Blocks;

public sealed record UnblockUserRequest(Guid UserId) : IRequest<Response<Unit>>, ITransactionalRequest;

/// <summary>Idempotent: unblocking someone who is not blocked still answers 204.</summary>
public sealed class UnblockUserHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IPessimisticLockService lockService,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UnblockUserRequest, Response<Unit>>
{
    public async Task<Response<Unit>> Handle(UnblockUserRequest request, CancellationToken cancellationToken)
    {
        var blockerId = currentUser.Id;
        await lockService.AcquireAdvisoryLockAsync(LockKeys.UserBlocks(blockerId), cancellationToken);

        var block = await db.UserBlocks
            .FirstOrDefaultAsync(x => x.BlockerId == blockerId && x.BlockedId == request.UserId, cancellationToken);
        if (block is null)
        {
            return NoContent();
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        db.UserBlocks.Remove(block);
        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = blockerId,
            Action = "USER_UNBLOCKED",
            Target = $"user:{request.UserId}",
            CreatedAt = now,
            UpdatedAt = now,
        });
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }
}
