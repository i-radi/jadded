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
/// Listings in every status. Without a status, every listing that is not deleted; live ones come first
/// unless a sort is requested.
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
            .Must(status => status is null || Statuses.Contains(status))
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage($"Status must be one of: {string.Join(", ", Statuses)}.");
    }

    /// <summary>Soft-deleted listings of any status.</summary>
    public const string Deleted = "Deleted";

    private static readonly string[] Statuses =
    [
        ListingStatuses.Draft,
        ListingStatuses.PendingReview,
        ListingStatuses.Approved,
        ListingStatuses.NeedsRevision,
        ListingStatuses.Rejected,
        ListingStatuses.Sold,
        ListingStatuses.Expired,
        ListingStatuses.SuspendedByReports,
        Deleted,
    ];
}

public sealed class ListAdminListingsPagedHandler(IApplicationDBContext db, TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ListAdminListingsPagedRequest, Response<PagedResult<AdminListingSummaryDto>>>
{
    public async Task<Response<PagedResult<AdminListingSummaryDto>>> Handle(
        ListAdminListingsPagedRequest request,
        CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var query = BuildFilteredQuery(db, request, now);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await BuildPageQuery(db, query, request, now).ToListAsync(cancellationToken);

        return Success(new PagedResult<AdminListingSummaryDto>(items, request.Page, request.PageSize, totalCount));
    }

    internal static IQueryable<Listing> BuildFilteredQuery(
        IApplicationDBContext db,
        ListAdminListingsPagedRequest request,
        DateTime now)
    {
        // Statuses are the effective ones: an Approved listing past its expiry is Expired before the job runs.
        var listings = request.Status == ListAdminListingsPagedRequestValidator.Deleted
            ? db.Listings.IgnoreQueryFilters().AsNoTracking().Where(l => l.IsDeleted)
            : db.Listings.AsNoTracking();
        listings = request.Status switch
        {
            null or ListAdminListingsPagedRequestValidator.Deleted => listings,
            ListingStatuses.Approved => listings.Where(l => l.Status == ListingStatuses.Approved && (l.ExpiresAt == null || l.ExpiresAt > now)),
            ListingStatuses.Expired => listings.Where(l => l.Status == ListingStatuses.Expired
                || (l.Status == ListingStatuses.Approved && l.ExpiresAt != null && l.ExpiresAt <= now)),
            _ => listings.Where(l => l.Status == request.Status),
        };

        // Search means listing id, title, or the seller's email or phone, which the generic table search cannot express.
        var term = request.Search?.Trim();
        if (!string.IsNullOrEmpty(term))
        {
            if (Guid.TryParse(term, out var id))
            {
                listings = listings.Where(l => l.Id == id);
            }
            else
            {
                var phone = PhoneFragment(term);
#pragma warning disable CA1304, CA1311, CA1862
                var lowered = term.ToLowerInvariant();
                listings = listings.Where(l => l.Title.ToLower().Contains(lowered)
                    || db.Users.Any(u => u.Id == l.SellerId
                        && (u.Email.ToLower().Contains(lowered)
                            || (phone != null && u.PhoneNumber != null && u.PhoneNumber.Contains(phone)))));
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

        return query;
    }

    internal static IQueryable<AdminListingSummaryDto> BuildPageQuery(
        IApplicationDBContext db,
        IQueryable<Listing> query,
        ListAdminListingsPagedRequest request,
        DateTime now) =>
        query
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
                    // A deleted listing's photos are deleted with it; they are still shown to the admin.
                    .Where(p => p.ListingId == l.Id && (l.IsDeleted || !p.IsDeleted))
                    .OrderByDescending(p => p.IsCover)
                    .ThenBy(p => p.SortOrder)
                    .Select(p => p.Url)
                    .FirstOrDefault(),
                db.ListingReports.Count(r => r.ListingId == l.Id && !r.IsDeleted && r.Status == ListingReportStatuses.Open),
                l.ApprovedAt,
                l.ExpiresAt,
                l.CreatedAt,
                db.ListingPhotos
                    .Where(p => p.ListingId == l.Id && (l.IsDeleted || !p.IsDeleted))
                    .OrderByDescending(p => p.IsCover)
                    .ThenBy(p => p.SortOrder)
                    .Select(p => p.ThumbnailUrl)
                    .FirstOrDefault()));

    /// <summary>Digits to look for in a stored "+20..." number, or null when the term is not a phone number.</summary>
    private static string? PhoneFragment(string term)
    {
        if (!term.All(c => char.IsAsciiDigit(c) || c is '+' or ' ' or '-'))
        {
            return null;
        }

        var digits = string.Concat(term.Where(char.IsAsciiDigit)).TrimStart('0');
        return digits.Length >= 4 ? digits : null;
    }
}
