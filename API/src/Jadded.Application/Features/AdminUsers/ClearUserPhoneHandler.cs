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

public sealed record ClearUserPhoneRequest(Guid UserId, string Reason)
    : IRequest<Response<AdminUserSummaryDto>>, ITransactionalRequest;

public sealed class ClearUserPhoneRequestValidator : AbstractValidator<ClearUserPhoneRequest>
{
    public ClearUserPhoneRequestValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Reason)
            .RequiredText("Reason", 500, "REASON_REQUIRED")
            .MinimumLength(5).WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Reason must be at least 5 characters.");
    }
}

/// <summary>Lets support free a number that the wrong account holds.</summary>
public sealed class ClearUserPhoneHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IEffectivePlanResolver effectivePlans,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ClearUserPhoneRequest, Response<AdminUserSummaryDto>>
{
    public async Task<Response<AdminUserSummaryDto>> Handle(
        ClearUserPhoneRequest request,
        CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == request.UserId, cancellationToken);
        if (user is null)
        {
            return NotFound<AdminUserSummaryDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (user.PhoneNumber is { Length: > 0 } phone)
        {
            user.PhoneNumber = null;
            user.IsPhoneVerified = false;
            user.UpdatedAt = now;
            db.AuditLogs.Add(new AuditLogRecord
            {
                Id = Guid.NewGuid(),
                ActorId = currentUser.Id,
                Action = "PHONE_CLEARED_BY_ADMIN",
                Target = $"user:{user.Id}",
                OldValue = phone.Length > 3 ? phone[^3..] : phone,
                Reason = request.Reason.Trim(),
                CreatedAt = now,
                UpdatedAt = now,
            });
            await db.SaveChangesAsync(cancellationToken);
        }

        return Success(await AdminUserMapper.ToSummaryAsync(db, effectivePlans, user, now, cancellationToken));
    }
}
