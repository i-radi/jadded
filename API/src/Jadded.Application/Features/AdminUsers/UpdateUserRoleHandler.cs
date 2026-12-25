using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.AdminUsers;

public sealed record UpdateUserRoleRequest(
    Guid UserId,
    string Role,
    string? Reason) : IRequest<Response<AdminUserSummaryDto>>, ITransactionalRequest;

public sealed class UpdateUserRoleRequestValidator : AbstractValidator<UpdateUserRoleRequest>
{
    public UpdateUserRoleRequestValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Role)
            .Must(role => UserRoles.All.Contains(role))
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Role must be Admin or User.");
        RuleFor(x => x.Reason).MaximumLength(500).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class UpdateUserRoleHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IAccessTokenStateCheck accessTokenStateCheck,
    IEffectivePlanResolver effectivePlans,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UpdateUserRoleRequest, Response<AdminUserSummaryDto>>
{
    public async Task<Response<AdminUserSummaryDto>> Handle(
        UpdateUserRoleRequest request,
        CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == request.UserId, cancellationToken);
        if (user is null)
        {
            return NotFound<AdminUserSummaryDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (user.Id == currentUser.Id)
        {
            return BadRequest<AdminUserSummaryDto>(
                "You cannot change your own role.",
                ApiErrorCodes.SelfRoleChangeNotAllowed);
        }

        if (string.Equals(request.Role, UserRoles.Admin, StringComparison.Ordinal) && user.IsBanned)
        {
            return BadRequest<AdminUserSummaryDto>(
                "Cannot promote a banned user to Admin.",
                ApiErrorCodes.BadRequest);
        }

        var previousRole = user.Role;
        var isDemoting = string.Equals(previousRole, UserRoles.Admin, StringComparison.Ordinal)
                         && string.Equals(request.Role, UserRoles.User, StringComparison.Ordinal);

        if (isDemoting)
        {
            var remainingActiveAdmins = await db.Users
                .CountAsync(
                    x => x.Role == UserRoles.Admin
                         && x.IsActive
                         && !x.IsBanned
                         && x.Id != user.Id,
                    cancellationToken);

            if (remainingActiveAdmins == 0)
            {
                return Conflict<AdminUserSummaryDto>(
                    "Cannot demote the last active Admin account.",
                    ApiErrorCodes.LastAdminProtected);
            }
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        user.Role = request.Role;
        user.UpdatedAt = now;

        if (string.Equals(request.Role, UserRoles.Admin, StringComparison.Ordinal))
        {
            ListingLimitOverrides.Clear(db, user, currentUser.Id, request.Reason?.Trim(), now);
        }

        if (isDemoting)
        {
            var activeTokens = await db.RefreshTokens
                .Where(t => t.UserId == user.Id && t.RevokedAt == null)
                .ToListAsync(cancellationToken);

            foreach (var token in activeTokens)
            {
                token.RevokedAt = now;
                token.UpdatedAt = now;
            }
        }

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = string.Equals(request.Role, UserRoles.Admin, StringComparison.Ordinal)
                ? "USER_PROMOTED_TO_ADMIN"
                : "USER_DEMOTED_TO_USER",
            Target = $"user:{user.Id}",
            OldValue = previousRole,
            NewValue = request.Role,
            Reason = request.Reason?.Trim(),
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        accessTokenStateCheck.InvalidateUser(user.Id);

        return Success(await AdminUserMapper.ToSummaryAsync(db, effectivePlans, user, now, cancellationToken));
    }
}
