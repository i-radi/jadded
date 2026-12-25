using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Listings;

public sealed record GetManagedListingRequest(Guid Id) : IRequest<Response<ListingDetailDto>>;

public sealed class GetManagedListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<GetManagedListingRequest, Response<ListingDetailDto>>
{
    public async Task<Response<ListingDetailDto>> Handle(
        GetManagedListingRequest request,
        CancellationToken cancellationToken)
    {
        var detail = await ListingMapper.LoadDetailAsync(db, request.Id, timeProvider.GetUtcNow().UtcDateTime, cancellationToken);
        if (detail is null)
        {
            return NotFound<ListingDetailDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        var isAdmin = string.Equals(currentUser.Role, UserRoles.Admin, StringComparison.Ordinal);
        if (detail.SellerId != currentUser.Id && !isAdmin)
        {
            return Forbidden<ListingDetailDto>(
                "You do not have permission to manage this listing.",
                ApiErrorCodes.ListingForbidden);
        }

        return Success(detail);
    }
}
