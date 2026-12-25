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

public sealed record ReclassifyIndividualRequest(
    Guid UserId,
    string Reason) : IRequest<Response<AdminUserSummaryDto>>, ITransactionalRequest;

public sealed class ReclassifyIndividualRequestValidator : AbstractValidator<ReclassifyIndividualRequest>
{
    public ReclassifyIndividualRequestValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Reason)
            .RequiredText("Reason", 300, "REASON_REQUIRED")
            .MinimumLength(5).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class ReclassifyIndividualHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IEffectivePlanResolver effectivePlans,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ReclassifyIndividualRequest, Response<AdminUserSummaryDto>>
{
    public async Task<Response<AdminUserSummaryDto>> Handle(
        ReclassifyIndividualRequest request,
        CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == request.UserId, cancellationToken);
        if (user is null)
        {
            return NotFound<AdminUserSummaryDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (!string.Equals(user.AccountType, UserAccountTypes.Merchant, StringComparison.Ordinal))
        {
            return Conflict<AdminUserSummaryDto>(
                "This account is already Individual.",
                ApiErrorCodes.AccountAlreadyIndividual);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        user.AccountType = UserAccountTypes.Individual;
        user.ShowroomName = null;
        user.IsVerifiedMerchant = false;
        user.MerchantVerifiedAt = null;
        user.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "USER_RECLASSIFIED_INDIVIDUAL",
            Target = $"user:{user.Id}",
            OldValue = UserAccountTypes.Merchant,
            NewValue = UserAccountTypes.Individual,
            Reason = request.Reason.Trim(),
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        return Success(await AdminUserMapper.ToSummaryAsync(db, effectivePlans, user, now, cancellationToken));
    }
}
