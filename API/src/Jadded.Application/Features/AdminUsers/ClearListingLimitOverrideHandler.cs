using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.AdminUsers;

public sealed record ClearListingLimitOverrideRequest(
    Guid UserId,
    string? Reason) : IRequest<Response<AdminUserSummaryDto>>, ITransactionalRequest;

public sealed class ClearListingLimitOverrideRequestValidator : AbstractValidator<ClearListingLimitOverrideRequest>
{
    public ClearListingLimitOverrideRequestValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Reason).MaximumLength(500).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class ClearListingLimitOverrideHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IEffectivePlanResolver effectivePlans,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ClearListingLimitOverrideRequest, Response<AdminUserSummaryDto>>
{
    public async Task<Response<AdminUserSummaryDto>> Handle(
        ClearListingLimitOverrideRequest request,
        CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == request.UserId, cancellationToken);
        if (user is null)
        {
            return NotFound<AdminUserSummaryDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        // Clearing when there is nothing to clear succeeds without an audit entry.
        if (ListingLimitOverrides.Clear(db, user, currentUser.Id, request.Reason?.Trim(), now))
        {
            user.UpdatedAt = now;
            await db.SaveChangesAsync(cancellationToken);
        }

        return Success(await AdminUserMapper.ToSummaryAsync(db, effectivePlans, user, now, cancellationToken));
    }
}
