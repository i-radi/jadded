using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.Auth;

public sealed record DeleteMyAccountRequest : IRequest<Response<Unit>>, ITransactionalRequest;

public sealed class DeleteMyAccountHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<DeleteMyAccountRequest, Response<Unit>>
{
    public async Task<Response<Unit>> Handle(DeleteMyAccountRequest request, CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == currentUser.Id, cancellationToken);
        if (user is null)
        {
            return NotFound<Unit>("User not found.", ApiErrorCodes.UserNotFound);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        user.FullName = "Deleted User";
        user.Email = $"deleted-{user.Id:N}@deleted.jadded.local";
        user.PhoneNumber = null;
        user.IsPhoneVerified = false;
        user.ShowroomName = null;
        user.IsVerifiedMerchant = false;
        user.MerchantVerifiedAt = null;
        user.IsActive = false;
        user.IsDeleted = true;
        user.DeletedAt = now;
        user.DeletedBy = user.Id;
        user.UpdatedAt = now;

        var activeTokens = await db.RefreshTokens
            .Where(t => t.UserId == user.Id && t.RevokedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAt = now;
            token.UpdatedAt = now;
        }

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = user.Id,
            Action = "USER_SELF_DELETED",
            Target = $"user:{user.Id}",
            Details = "User confirmed self-service account deletion.",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }
}
