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

public sealed record ReclassifyMerchantRequest(
    Guid UserId,
    string? ShowroomName,
    string Reason) : IRequest<Response<AdminUserSummaryDto>>, ITransactionalRequest;

public sealed class ReclassifyMerchantRequestValidator : AbstractValidator<ReclassifyMerchantRequest>
{
    public ReclassifyMerchantRequestValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.ShowroomName).MaximumLength(160).WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Reason)
            .RequiredText("Reason", 300, "REASON_REQUIRED")
            .MinimumLength(5).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class ReclassifyMerchantHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IEffectivePlanResolver effectivePlans,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ReclassifyMerchantRequest, Response<AdminUserSummaryDto>>
{
    public async Task<Response<AdminUserSummaryDto>> Handle(
        ReclassifyMerchantRequest request,
        CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == request.UserId, cancellationToken);
        if (user is null)
        {
            return NotFound<AdminUserSummaryDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var previousType = user.AccountType;

        user.AccountType = UserAccountTypes.Merchant;
        if (!string.IsNullOrWhiteSpace(request.ShowroomName))
        {
            user.ShowroomName = request.ShowroomName.Trim();
        }
        user.IsVerifiedMerchant = false;
        user.MerchantVerifiedAt = null;
        user.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "USER_RECLASSIFIED_TO_MERCHANT",
            Target = $"user:{user.Id}",
            OldValue = previousType,
            NewValue = UserAccountTypes.Merchant,
            Reason = request.Reason.Trim(),
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        return Success(await AdminUserMapper.ToSummaryAsync(db, effectivePlans, user, now, cancellationToken));
    }
}
