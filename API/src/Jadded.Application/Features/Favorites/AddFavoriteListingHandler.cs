using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.Favorites;

public sealed record AddFavoriteListingRequest(Guid ListingId) : IRequest<Response<FavoriteStatusDto>>;

public sealed class AddFavoriteListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<AddFavoriteListingRequest, Response<FavoriteStatusDto>>
{
    public async Task<Response<FavoriteStatusDto>> Handle(
        AddFavoriteListingRequest request,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var userId = currentUser.Id;

        var visible = await PublicListingQueries.Visible(db, now)
            .AnyAsync(l => l.Id == request.ListingId, cancellationToken);

        if (!visible)
        {
            return NotFound<FavoriteStatusDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        var alreadySaved = await db.ListingFavorites
            .AsNoTracking()
            .AnyAsync(f => f.UserId == userId && f.ListingId == request.ListingId, cancellationToken);

        if (!alreadySaved)
        {
            db.ListingFavorites.Add(new ListingFavorite
            {
                UserId = userId,
                ListingId = request.ListingId,
                CreatedAt = now,
                UpdatedAt = now,
            });

            try
            {
                await db.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
            {
                // A concurrent request saved the same favorite first; the outcome is the same.
            }
        }

        return Success(new FavoriteStatusDto(request.ListingId, true));
    }
}
