using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.AdminListings;

/// <summary>
/// Listings an Admin can take down: Approved, SuspendedByReports, Expired, and Sold while still
/// reactivatable. Live ones come first unless a sort is requested.
/// </summary>
public sealed record ListAdminListingsPagedRequest(
    int Page,
    int PageSize,
    string? Search,
    string? SortBy,
    string? SortDir,
    IReadOnlyList<ColumnFilterRule>? Filters,
    string? Status = null)
    : IRequest<Response<PagedResult<AdminListingSummaryDto>>>, IDataTablePagedRequest;

public sealed class ListAdminListingsPagedRequestValidator : AbstractValidator<ListAdminListingsPagedRequest>
{
    public ListAdminListingsPagedRequestValidator()
    {
        this.AddOffsetPagingRules();
        RuleFor(x => x.Status)
            .Must(status => status is null or ListingStatuses.Approved or ListingStatuses.SuspendedByReports
                or ListingStatuses.Expired or ListingStatuses.Sold)
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Status must be Approved, SuspendedByReports, Expired or Sold.");
    }
}

public sealed class ListAdminListingsPagedHandler(IApplicationDBContext db, TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ListAdminListingsPagedRequest, Response<PagedResult<AdminListingSummaryDto>>>
{
    public async Task<Response<PagedResult<AdminListingSummaryDto>>> Handle(
        ListAdminListingsPagedRequest request,
        CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var soldSince = now.AddDays(-ListingLifecycle.ReactivateWindowDays);

        // Statuses are the effective ones: an Approved listing past its expiry is Expired before the job runs.
        var listings = db.Listings.AsNoTracking();
        listings = request.Status switch
        {
            ListingStatuses.Approved => listings.Where(l => l.Status == ListingStatuses.Approved && (l.ExpiresAt == null || l.ExpiresAt > now)),
            ListingStatuses.SuspendedByReports => listings.Where(l => l.Status == ListingStatuses.SuspendedByReports),
            ListingStatuses.Expired => listings.Where(l => l.Status == ListingStatuses.Expired
                || (l.Status == ListingStatuses.Approved && l.ExpiresAt != null && l.ExpiresAt <= now)),
            ListingStatuses.Sold => listings.Where(l => l.Status == ListingStatuses.Sold && l.SoldAt != null && l.SoldAt >= soldSince),
            _ => listings.Where(l => l.Status == ListingStatuses.Approved
                || l.Status == ListingStatuses.SuspendedByReports
                || l.Status == ListingStatuses.Expired
                || (l.Status == ListingStatuses.Sold && l.SoldAt != null && l.SoldAt >= soldSince)),
        };

        // Search means listing id, title or seller email, which the generic table search cannot express.
        var term = request.Search?.Trim();
        if (!string.IsNullOrEmpty(term))
        {
            if (Guid.TryParse(term, out var id))
            {
                listings = listings.Where(l => l.Id == id);
            }
            else
            {
#pragma warning disable CA1304, CA1311, CA1862
                var lowered = term.ToLowerInvariant();
                listings = listings.Where(l => l.Title.ToLower().Contains(lowered)
                    || db.Users.Any(u => u.Id == l.SellerId && u.Email.ToLower().Contains(lowered)));
#pragma warning restore CA1304, CA1311, CA1862
            }
        }

        var query = AdminListingDataTableMap.Instance.Apply(listings, request with { Search = null });
        if (string.IsNullOrWhiteSpace(request.SortBy))
        {
            query = query
                .OrderBy(l => l.Status == ListingStatuses.SuspendedByReports
                              || (l.Status == ListingStatuses.Approved && (l.ExpiresAt == null || l.ExpiresAt > now))
                    ? 0
                    : 1)
                .ThenByDescending(l => l.CreatedAt);
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var items = await query
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .Select(l => new AdminListingSummaryDto(
                l.Id,
                l.Title,
                l.PriceEgp,
                l.Status == ListingStatuses.Approved && l.ExpiresAt != null && l.ExpiresAt <= now
                    ? ListingStatuses.Expired
                    : l.Status,
                l.SellerId,
                db.Users.Where(u => u.Id == l.SellerId).Select(u => u.FullName).FirstOrDefault() ?? string.Empty,
                db.Users.Where(u => u.Id == l.SellerId).Select(u => u.Email).FirstOrDefault() ?? string.Empty,
                db.ListingPhotos
                    .Where(p => p.ListingId == l.Id)
                    .OrderByDescending(p => p.IsCover)
                    .ThenBy(p => p.SortOrder)
                    .Select(p => p.Url)
                    .FirstOrDefault(),
                db.ListingReports.Count(r => r.ListingId == l.Id && r.Status == ListingReportStatuses.Open),
                l.ApprovedAt,
                l.ExpiresAt,
                l.CreatedAt))
            .ToListAsync(cancellationToken);

        return Success(new PagedResult<AdminListingSummaryDto>(items, request.Page, request.PageSize, totalCount));
    }
}
