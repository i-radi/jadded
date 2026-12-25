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

namespace Jadded.Application.Features.AdminUsers;

public sealed record VerifyUserPhoneRequest(Guid UserId, string Reason)
    : IRequest<Response<AdminUserSummaryDto>>, ITransactionalRequest;

public sealed class VerifyUserPhoneRequestValidator : AbstractValidator<VerifyUserPhoneRequest>
{
    public VerifyUserPhoneRequestValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Reason)
            .RequiredText("Reason", 500, "REASON_REQUIRED")
            .MinimumLength(5).WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Reason must be at least 5 characters.");
    }
}

/// <summary>For accounts that cannot receive the WhatsApp code, such as store reviewers (STORY-060).</summary>
public sealed class VerifyUserPhoneHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IEffectivePlanResolver effectivePlans,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<VerifyUserPhoneRequest, Response<AdminUserSummaryDto>>
{
    public async Task<Response<AdminUserSummaryDto>> Handle(
        VerifyUserPhoneRequest request,
        CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == request.UserId, cancellationToken);
        if (user is null)
        {
            return NotFound<AdminUserSummaryDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (string.IsNullOrWhiteSpace(user.PhoneNumber))
        {
            return Conflict<AdminUserSummaryDto>("This account has no phone number.", ApiErrorCodes.PhoneNotSet);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (!user.IsPhoneVerified)
        {
            user.IsPhoneVerified = true;
            user.UpdatedAt = now;
            db.AuditLogs.Add(new AuditLogRecord
            {
                Id = Guid.NewGuid(),
                ActorId = currentUser.Id,
                Action = "PHONE_VERIFIED_BY_ADMIN",
                Target = $"user:{user.Id}",
                OldValue = "false",
                NewValue = "true",
                Reason = request.Reason.Trim(),
                CreatedAt = now,
                UpdatedAt = now,
            });
            await db.SaveChangesAsync(cancellationToken);
        }

        return Success(await AdminUserMapper.ToSummaryAsync(db, effectivePlans, user, now, cancellationToken));
    }
}
