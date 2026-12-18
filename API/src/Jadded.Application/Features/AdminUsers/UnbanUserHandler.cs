using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.AdminUsers;

public sealed record UnbanUserRequest(
    Guid UserId,
    string? Note) : IRequest<Response<AdminUserSummaryDto>>, ITransactionalRequest;

public sealed class UnbanUserRequestValidator : AbstractValidator<UnbanUserRequest>
{
    public UnbanUserRequestValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Note).MaximumLength(500).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class UnbanUserHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IAccessTokenStateCheck accessTokenStateCheck,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UnbanUserRequest, Response<AdminUserSummaryDto>>
{
    public async Task<Response<AdminUserSummaryDto>> Handle(
        UnbanUserRequest request,
        CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == request.UserId, cancellationToken);
        if (user is null)
        {
            return NotFound<AdminUserSummaryDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var previousReason = user.BanReason;

        user.IsBanned = false;
        user.BanReason = null;
        user.BannedAt = null;
        user.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "USER_UNBANNED",
            Target = $"user:{user.Id}",
            OldValue = previousReason ?? "true",
            NewValue = "false",
            Reason = request.Note?.Trim(),
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        accessTokenStateCheck.InvalidateUser(user.Id);

        return Success(AdminUserMapper.ToSummary(user));
    }
}
