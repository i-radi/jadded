using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Favorites;

public sealed record ListFavoriteListingsRequest(int Page = 1, int PageSize = 20)
    : IRequest<Response<PagedResult<PublicListingSummaryDto>>>;

/// <summary>The caller's saved listings that are still publicly visible, newest favorite first (STORY-029).</summary>
public sealed class ListFavoriteListingsHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IAppSettingsStore settings,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ListFavoriteListingsRequest, Response<PagedResult<PublicListingSummaryDto>>>
{
    public async Task<Response<PagedResult<PublicListingSummaryDto>>> Handle(
        ListFavoriteListingsRequest request,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (request.Page < 1 || request.PageSize is < 1 or > ListPublicListingsHandler.MaxPageSize)
        {
            return UnprocessableEntity<PagedResult<PublicListingSummaryDto>>(
                $"Page must be at least 1 and PageSize between 1 and {ListPublicListingsHandler.MaxPageSize}.",
                ApiErrorCodes.ValidationError);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var userId = currentUser.Id;

        var favorites =
            from f in db.ListingFavorites.AsNoTracking()
            join l in PublicListingQueries.Visible(db, now) on f.ListingId equals l.Id
            where f.UserId == userId && !db.UserBlocks.Any(b => b.BlockerId == userId && b.BlockedId == l.SellerId)
            select new { f.ListingId, f.CreatedAt };

        var totalCount = await favorites.CountAsync(cancellationToken);

        var pageIds = await favorites
            .OrderByDescending(f => f.CreatedAt)
            .ThenBy(f => f.ListingId)
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .Select(f => f.ListingId)
            .ToListAsync(cancellationToken);

        var items = await PublicListingQueries.LoadSummariesAsync(
            db,
            pageIds,
            userId,
            now,
            origin: null,
            await settings.IsPaidPlansEnabledAsync(cancellationToken),
            cancellationToken);

        return Success(new PagedResult<PublicListingSummaryDto>(items, request.Page, request.PageSize, totalCount));
    }
}
