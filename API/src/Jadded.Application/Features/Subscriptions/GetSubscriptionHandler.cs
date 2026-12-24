using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.Subscriptions;

public sealed record GetSubscriptionRequest(Guid Id) : IRequest<Response<SubscriptionStatusDto>>;

/// <summary>Lets a client poll its own purchase after returning from checkout.</summary>
public sealed class GetSubscriptionHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<GetSubscriptionRequest, Response<SubscriptionStatusDto>>
{
    public async Task<Response<SubscriptionStatusDto>> Handle(GetSubscriptionRequest request, CancellationToken cancellationToken)
    {
        var row = await db.UserSubscriptions
            .AsNoTracking()
            .Where(s => s.Id == request.Id && s.UserId == currentUser.Id)
            .Select(s => new
            {
                s.Id,
                s.Status,
                s.PaymentMethod,
                s.StartsAt,
                s.EndsAt,
                PlanCode = db.SubscriptionPlans.IgnoreQueryFilters().Where(p => p.Id == s.PlanId).Select(p => p.Code).FirstOrDefault(),
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (row is null)
        {
            return NotFound<SubscriptionStatusDto>("Subscription not found.", ApiErrorCodes.SubscriptionNotFound);
        }

        // The daily job may not have run yet (or at all): report the window, not the stored flag.
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var status = row.Status == SubscriptionStatuses.Active && row.EndsAt <= now
            ? SubscriptionStatuses.Expired
            : row.Status;

        return Success(new SubscriptionStatusDto(row.Id, row.PlanCode ?? string.Empty, status, row.PaymentMethod, row.StartsAt, row.EndsAt));
    }
}
