using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Favorites;

public sealed record RemoveFavoriteListingRequest(Guid ListingId) : IRequest<Response<Unit>>;

/// <summary>Idempotent: removing a listing that is not saved (or no longer visible) still answers 204.</summary>
public sealed class RemoveFavoriteListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser)
    : ResponseHandler, IRequestHandler<RemoveFavoriteListingRequest, Response<Unit>>
{
    public async Task<Response<Unit>> Handle(
        RemoveFavoriteListingRequest request,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var userId = currentUser.Id;
        var favorite = await db.ListingFavorites
            .FirstOrDefaultAsync(f => f.UserId == userId && f.ListingId == request.ListingId, cancellationToken);

        if (favorite is not null)
        {
            // ListingFavorite is IEphemeralEntity, so this is a physical delete.
            db.ListingFavorites.Remove(favorite);
            try
            {
                await db.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateConcurrencyException)
            {
                // Already removed by a concurrent request.
            }
        }

        return NoContent();
    }
}
