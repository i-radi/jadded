using System.Globalization;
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

public sealed record SetListingLimitOverrideRequest(
    Guid UserId,
    int Limit,
    DateTimeOffset Until,
    string Reason) : IRequest<Response<AdminUserSummaryDto>>, ITransactionalRequest;

public sealed class SetListingLimitOverrideRequestValidator : AbstractValidator<SetListingLimitOverrideRequest>
{
    public SetListingLimitOverrideRequestValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Limit)
            .InclusiveBetween(SetListingLimitOverrideHandler.MinLimit, SetListingLimitOverrideHandler.MaxLimit)
            .WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Reason)
            .RequiredText("Reason", 500, "REASON_REQUIRED")
            .MinimumLength(5).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class SetListingLimitOverrideHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IEffectivePlanResolver effectivePlans,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<SetListingLimitOverrideRequest, Response<AdminUserSummaryDto>>
{
    public const int MinLimit = 1;
    public const int MaxLimit = 50;
    public const int MaxDays = 365;

    public async Task<Response<AdminUserSummaryDto>> Handle(
        SetListingLimitOverrideRequest request,
        CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var until = request.Until.UtcDateTime;
        if (until <= now || until > now.AddDays(MaxDays))
        {
            return BadRequest<AdminUserSummaryDto>(
                $"Until must be in the future and at most {MaxDays} days ahead.",
                ApiErrorCodes.ValidationError);
        }

        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == request.UserId, cancellationToken);
        if (user is null)
        {
            return NotFound<AdminUserSummaryDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (string.Equals(user.Role, UserRoles.Admin, StringComparison.Ordinal))
        {
            return BadRequest<AdminUserSummaryDto>(
                "Admin accounts cannot have a listing limit override.",
                ApiErrorCodes.ListingLimitNotAllowed);
        }

        if (user.IsBanned)
        {
            // Not USER_BANNED: clients read that code as "your own session is banned".
            return Conflict<AdminUserSummaryDto>(
                "A banned user cannot have a listing limit override.",
                ApiErrorCodes.TargetUserBanned);
        }

        var previous = Describe(user);
        user.ListingLimitOverride = request.Limit;
        user.ListingLimitOverrideUntil = until;
        user.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "USER_LISTING_LIMIT_SET",
            Target = $"user:{user.Id}",
            OldValue = previous,
            NewValue = Describe(user),
            Reason = request.Reason.Trim(),
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        return Success(await AdminUserMapper.ToSummaryAsync(db, effectivePlans, user, now, cancellationToken));
    }

    internal static string Describe(User user) =>
        user.ListingLimitOverride is { } limit && user.ListingLimitOverrideUntil is { } until
            ? string.Create(CultureInfo.InvariantCulture, $"limit={limit};until={until:O}")
            : "none";
}
