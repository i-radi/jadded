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

public sealed record VerifyMerchantRequest(
    Guid UserId,
    bool Verified,
    string? Note) : IRequest<Response<AdminUserSummaryDto>>, ITransactionalRequest;

public sealed class VerifyMerchantRequestValidator : AbstractValidator<VerifyMerchantRequest>
{
    public VerifyMerchantRequestValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Note).MaximumLength(300).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class VerifyMerchantHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IEffectivePlanResolver effectivePlans,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<VerifyMerchantRequest, Response<AdminUserSummaryDto>>
{
    public async Task<Response<AdminUserSummaryDto>> Handle(
        VerifyMerchantRequest request,
        CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == request.UserId, cancellationToken);
        if (user is null)
        {
            return NotFound<AdminUserSummaryDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (request.Verified && !string.Equals(user.AccountType, UserAccountTypes.Merchant, StringComparison.Ordinal))
        {
            return BadRequest<AdminUserSummaryDto>(
                "Only Merchant accounts can receive a verified merchant badge.",
                ApiErrorCodes.MerchantAccountRequired);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var previous = user.IsVerifiedMerchant;
        user.IsVerifiedMerchant = request.Verified;
        user.MerchantVerifiedAt = request.Verified ? now : null;
        user.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = request.Verified ? "MERCHANT_VERIFIED" : "MERCHANT_UNVERIFIED",
            Target = $"user:{user.Id}",
            OldValue = previous.ToString(),
            NewValue = request.Verified.ToString(),
            Reason = request.Note?.Trim(),
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        return Success(await AdminUserMapper.ToSummaryAsync(db, effectivePlans, user, now, cancellationToken));
    }
}
