using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Auth;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.AdminUsers;

public sealed record DeleteUserAccountRequest(Guid UserId, string Reason)
    : IRequest<Response<Unit>>, ITransactionalRequest;

public sealed class DeleteUserAccountRequestValidator : AbstractValidator<DeleteUserAccountRequest>
{
    public DeleteUserAccountRequestValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Reason)
            .RequiredText("Reason", 500, "REASON_REQUIRED")
            .MinimumLength(5).WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Reason must be at least 5 characters.");
    }
}

/// <summary>Honours a deletion request that reached support, for someone who cannot sign in to do it.</summary>
public sealed class DeleteUserAccountHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    AccountDeletionService deletion,
    IPessimisticLockService lockService,
    IPostCommitActions postCommit,
    IAccessTokenStateCheck accessTokenStateCheck,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<DeleteUserAccountRequest, Response<Unit>>
{
    public async Task<Response<Unit>> Handle(DeleteUserAccountRequest request, CancellationToken cancellationToken)
    {
        await lockService.AcquireAdvisoryLockAsync(LockKeys.UserSessions(request.UserId), cancellationToken);

        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == request.UserId, cancellationToken);
        if (user is null)
        {
            return NotFound<Unit>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (user.Role == UserRoles.Admin)
        {
            return Conflict<Unit>("Admin accounts cannot be deleted. Remove the admin role first.", ApiErrorCodes.Conflict);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        await deletion.DeleteAsync(user, currentUser.Id, now, cancellationToken);

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "USER_DELETED_BY_ADMIN",
            Target = $"user:{user.Id}",
            Reason = request.Reason.Trim(),
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        await postCommit.RunAfterCommitAsync(_ =>
        {
            accessTokenStateCheck.InvalidateUser(user.Id);
            return Task.CompletedTask;
        });
        return NoContent();
    }
}
