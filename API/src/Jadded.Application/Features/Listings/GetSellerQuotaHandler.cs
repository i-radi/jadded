using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.Listings;

public sealed record GetSellerQuotaRequest : IRequest<Response<SellerQuotaStatusDto>>;

public sealed class GetSellerQuotaHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    ISellerQuotaProvider quotaProvider,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<GetSellerQuotaRequest, Response<SellerQuotaStatusDto>>
{
    public async Task<Response<SellerQuotaStatusDto>> Handle(
        GetSellerQuotaRequest request,
        CancellationToken cancellationToken)
    {
        var quota = await quotaProvider.GetQuotaAsync(currentUser.Id, cancellationToken);
        var activeCount = await db.Listings
            .AsNoTracking()
            .CountAsync(
                ListingLifecycle.OccupiesSlot(currentUser.Id, timeProvider.GetUtcNow().UtcDateTime),
                cancellationToken);

        var max = quota.MaxActiveListings;
        int? remaining = max is { } limit ? Math.Max(0, limit - activeCount) : null;

        return Success(new SellerQuotaStatusDto(
            quota.PlanCode,
            max,
            activeCount,
            remaining,
            quota.ListingDurationDays));
    }
}
