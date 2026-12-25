using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Domain.Listings;
using Jadded.Domain.Subscriptions;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.AdminModeration;

public sealed record ListModerationQueuePagedRequest(
    int Page,
    int PageSize,
    string? Search,
    string? SortBy,
    string? SortDir,
    IReadOnlyList<ColumnFilterRule>? Filters)
    : IRequest<Response<PagedResult<ModerationQueueItemDto>>>, IDataTablePagedRequest;

public sealed class ListModerationQueuePagedRequestValidator : AbstractValidator<ListModerationQueuePagedRequest>
{
    public ListModerationQueuePagedRequestValidator()
    {
        this.AddOffsetPagingRules();
    }
}

public sealed class ListModerationQueuePagedHandler(
    IApplicationDBContext db,
    IAppSettingsStore settings,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ListModerationQueuePagedRequest, Response<PagedResult<ModerationQueueItemDto>>>
{
    public async Task<Response<PagedResult<ModerationQueueItemDto>>> Handle(
        ListModerationQueuePagedRequest request,
        CancellationToken cancellationToken)
    {
        var paidPlansEnabled = await settings.IsPaidPlansEnabledAsync(cancellationToken);
        var query = BuildFilteredQuery(db, request, timeProvider.GetUtcNow().UtcDateTime, paidPlansEnabled);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await BuildPageQuery(db, query, request).ToListAsync(cancellationToken);

        return Success(new PagedResult<ModerationQueueItemDto>(items, request.Page, request.PageSize, totalCount));
    }

    internal static IQueryable<Listing> BuildFilteredQuery(
        IApplicationDBContext db,
        ListModerationQueuePagedRequest request,
        DateTime now,
        bool paidPlansEnabled)
    {
        var hasStatusFilter = request.Filters?.Any(
            f => string.Equals(f.Field, "status", StringComparison.OrdinalIgnoreCase)) == true;

        var baseListings = db.Listings.AsNoTracking();
        if (!hasStatusFilter)
        {
            baseListings = baseListings.Where(l => l.Status == ListingStatuses.PendingReview);
        }

        var query = ModerationQueueDataTableMap.Instance.Apply(baseListings, request);

        if (string.IsNullOrWhiteSpace(request.SortBy) && !paidPlansEnabled)
        {
            // Oldest waiting first: a resubmitted listing joins the back of the queue.
            query = query.OrderBy(l => l.ReviewEnteredAt ?? l.CreatedAt);
        }
        else if (string.IsNullOrWhiteSpace(request.SortBy))
        {
            // Sellers on a higher plan are reviewed first; within the same priority the queue is FIFO.
            // Only a subscription inside its time window counts (the Launch Promo grants no priority).
            query = query
                .OrderByDescending(l => db.UserSubscriptions
                    .Where(s => s.UserId == l.SellerId
                                && s.Status == SubscriptionStatuses.Active
                                && s.StartsAt <= now
                                && s.EndsAt > now)
                    .Join(db.SubscriptionPlans, s => s.PlanId, p => p.Id, (s, p) => (int?)p.PriorityWeight)
                    .Max() ?? 0)
                .ThenBy(l => l.ReviewEnteredAt ?? l.CreatedAt);
        }

        return query;
    }

    internal static IQueryable<ModerationQueueItemDto> BuildPageQuery(
        IApplicationDBContext db,
        IQueryable<Listing> query,
        ListModerationQueuePagedRequest request) =>
        query
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .Select(l => new ModerationQueueItemDto(
                l.Id,
                l.SellerId,
                db.Users.Where(u => u.Id == l.SellerId).Select(u => u.FullName).FirstOrDefault() ?? string.Empty,
                db.Users.Where(u => u.Id == l.SellerId).Select(u => u.AccountType).FirstOrDefault() ?? UserAccountTypes.Individual,
                db.Users.Where(u => u.Id == l.SellerId).Select(u => u.IsVerifiedMerchant).FirstOrDefault(),
                l.Title,
                l.PriceEgp,
                l.IsNegotiable,
                l.Condition,
                l.DefectDescription,
                l.HasDelivery,
                l.Status,
                l.ModerationNote,
                l.CategoryId,
                db.Categories.Where(c => c.Id == l.CategoryId).Select(c => c.NameAr).FirstOrDefault() ?? string.Empty,
                db.Categories.Where(c => c.Id == l.CategoryId).Select(c => c.NameEn).FirstOrDefault() ?? string.Empty,
                l.GovernorateId,
                db.Governorates.Where(g => g.Id == l.GovernorateId).Select(g => g.NameAr).FirstOrDefault() ?? string.Empty,
                db.Governorates.Where(g => g.Id == l.GovernorateId).Select(g => g.NameEn).FirstOrDefault() ?? string.Empty,
                l.DistrictId,
                db.Districts.Where(d => d.Id == l.DistrictId).Select(d => d.NameAr).FirstOrDefault() ?? string.Empty,
                db.Districts.Where(d => d.Id == l.DistrictId).Select(d => d.NameEn).FirstOrDefault() ?? string.Empty,
                db.ListingPhotos
                    .Where(p => p.ListingId == l.Id)
                    .OrderByDescending(p => p.IsCover)
                    .ThenBy(p => p.SortOrder)
                    .Select(p => p.Url)
                    .FirstOrDefault(),
                l.CreatedAt,
                l.ReviewEnteredAt,
                db.ListingPhotos
                    .Where(p => p.ListingId == l.Id)
                    .OrderByDescending(p => p.IsCover)
                    .ThenBy(p => p.SortOrder)
                    .Select(p => p.ThumbnailUrl)
                    .FirstOrDefault()));
}
