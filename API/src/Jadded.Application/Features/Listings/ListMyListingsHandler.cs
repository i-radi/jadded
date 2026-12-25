using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.Listings;

public sealed record ListMyListingsRequest(
    int Page = 1,
    int PageSize = 20,
    string? Status = null,
    string? Search = null) : IRequest<Response<PagedResult<SellerListingSummaryDto>>>;

public sealed class ListMyListingsRequestValidator : AbstractValidator<ListMyListingsRequest>
{
    public ListMyListingsRequestValidator()
    {
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, 100);
    }
}

public sealed class ListMyListingsHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IAppSettingsStore settings,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ListMyListingsRequest, Response<PagedResult<SellerListingSummaryDto>>>
{
    public async Task<Response<PagedResult<SellerListingSummaryDto>>> Handle(
        ListMyListingsRequest request,
        CancellationToken cancellationToken)
    {
        var query = db.Listings
            .AsNoTracking()
            .Where(l => l.SellerId == currentUser.Id);

        var now = timeProvider.GetUtcNow().UtcDateTime;

        if (!string.IsNullOrWhiteSpace(request.Status))
        {
            // Filter on the effective status: an Approved listing past its expiry is Expired to its owner
            // before the scheduled job has flipped the row.
            var status = request.Status.Trim();
            query = status switch
            {
                ListingStatuses.Approved => query.Where(l => l.Status == status && (l.ExpiresAt == null || l.ExpiresAt > now)),
                ListingStatuses.Expired => query.Where(l => l.Status == status
                    || (l.Status == ListingStatuses.Approved && l.ExpiresAt != null && l.ExpiresAt <= now)),
                _ => query.Where(l => l.Status == status),
            };
        }

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var term = request.Search.Trim().ToLowerInvariant();
#pragma warning disable CA1304, CA1311, CA1862
            query = query.Where(l => l.Title.ToLower().Contains(term));
#pragma warning restore CA1304, CA1311, CA1862
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var renewHorizon = now.AddDays(ListingLifecycle.RenewWindowDays);
        var soldSince = now.AddDays(-ListingLifecycle.ReactivateWindowDays);
        var paidPlansEnabled = await settings.IsPaidPlansEnabledAsync(cancellationToken);

        var items = await query
            .OrderByDescending(l => l.CreatedAt)
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .Select(l => new SellerListingSummaryDto(
                l.Id,
                l.Title,
                l.PriceEgp,
                l.IsNegotiable,
                l.Condition,
                l.Status,
                l.ModerationNote,
                l.RejectionSource,
                l.CategoryId,
                db.Categories.Where(c => c.Id == l.CategoryId).Select(c => c.NameAr).FirstOrDefault() ?? string.Empty,
                db.Categories.Where(c => c.Id == l.CategoryId).Select(c => c.NameEn).FirstOrDefault() ?? string.Empty,
                l.GovernorateId,
                l.DistrictId,
                db.Districts.Where(d => d.Id == l.DistrictId).Select(d => d.NameAr).FirstOrDefault() ?? string.Empty,
                db.Districts.Where(d => d.Id == l.DistrictId).Select(d => d.NameEn).FirstOrDefault() ?? string.Empty,
                db.ListingPhotos
                    .Where(p => p.ListingId == l.Id)
                    .OrderByDescending(p => p.IsCover)
                    .ThenBy(p => p.SortOrder)
                    .Select(p => p.Url)
                    .FirstOrDefault(),
                l.ApprovedAt,
                l.ExpiresAt,
                l.SoldAt,
                l.CreatedAt,
                paidPlansEnabled && l.IsFeatured && l.FeaturedUntil != null && l.FeaturedUntil > now,
                paidPlansEnabled && l.IsFeatured && l.FeaturedUntil != null && l.FeaturedUntil > now ? l.FeaturedUntil : null,

                // Query-side copies of the ListingLifecycle rules.
                l.Status == ListingStatuses.Expired
                    || (l.Status == ListingStatuses.Approved && l.ExpiresAt != null && l.ExpiresAt <= renewHorizon),
                l.Status == ListingStatuses.Sold && l.SoldAt != null && l.SoldAt >= soldSince,
                l.Status == ListingStatuses.NeedsRevision
                    || (l.Status == ListingStatuses.Rejected && l.RejectionSource == ListingRejectionSources.Moderation),
                db.ListingPhotos
                    .Where(p => p.ListingId == l.Id)
                    .OrderByDescending(p => p.IsCover)
                    .ThenBy(p => p.SortOrder)
                    .Select(p => p.ThumbnailUrl)
                    .FirstOrDefault()))
            .ToListAsync(cancellationToken);

        return Success(new PagedResult<SellerListingSummaryDto>(items, request.Page, request.PageSize, totalCount));
    }
}
