using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Seo;

public sealed record ListSeoListingsRequest(int Page, int PageSize) : IRequest<Response<PagedResult<SeoListingDto>>>;

/// <summary>Sitemap entries, oldest first so earlier pages stay the same as listings are added.</summary>
public sealed class ListSeoListingsHandler(IApplicationDBContext db, TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ListSeoListingsRequest, Response<PagedResult<SeoListingDto>>>
{
    public const int MaxPageSize = 5000;

    public async Task<Response<PagedResult<SeoListingDto>>> Handle(
        ListSeoListingsRequest request,
        CancellationToken cancellationToken)
    {
        if (request.Page < 1 || request.PageSize is < 1 or > MaxPageSize)
        {
            return UnprocessableEntity<PagedResult<SeoListingDto>>(
                $"Page must be at least 1 and PageSize between 1 and {MaxPageSize}.",
                ApiErrorCodes.ValidationError);
        }

        var listings = PublicListingQueries.Visible(db, timeProvider.GetUtcNow().UtcDateTime);
        var total = await listings.CountAsync(cancellationToken);

        // Beyond the last row without overflowing on a huge page number.
        var skip = (int)Math.Min((long)(request.Page - 1) * request.PageSize, total);
        var items = await listings
            .OrderBy(l => l.CreatedAt)
            .ThenBy(l => l.Id)
            .Skip(skip)
            .Take(request.PageSize)
            .Select(l => new SeoListingDto(l.Id, l.UpdatedAt))
            .ToListAsync(cancellationToken);

        return Success(new PagedResult<SeoListingDto>(items, request.Page, request.PageSize, total));
    }
}
