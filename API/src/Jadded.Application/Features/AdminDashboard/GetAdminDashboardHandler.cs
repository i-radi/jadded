using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.AdminAlerts;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.AdminDashboard;

public sealed record AdminDashboardDto(
    DateTime GeneratedAt,
    string TimeZone,
    DateTime? TrackingSince,
    DashboardSnapshotDto Snapshot,
    DashboardPeriodsDto Periods);

/// <summary>State right now. <see cref="MerchantShare"/> is a fraction of 1, null with no active listing.</summary>
public sealed record DashboardSnapshotDto(
    int ActiveIndividual,
    int ActiveMerchant,
    double? MerchantShare,
    int AwaitingReview,
    DateTime? OldestReviewEnteredAt,
    int OverdueListings,
    int OverdueReports,
    int OverdueProofs);

public sealed record DashboardPeriodsDto(DashboardPeriodDto Today, DashboardPeriodDto Last7, DashboardPeriodDto Last30);

public sealed record DashboardPeriodDto(
    DateTime From,
    DateTime To,
    int NewUsers,
    int ContactReveals,
    int UniqueContacts,
    ContactedCohortDto ContactedWithin7d,
    int Waitlist,
    IReadOnlyList<UtmCountDto> Utm);

/// <summary><see cref="Share"/> is a fraction of 1, null when the cohort is empty.</summary>
public sealed record ContactedCohortDto(int Cohort, int Contacted, double? Share);

public sealed record UtmCountDto(string Source, int Count);

public sealed record GetAdminDashboardRequest : IRequest<Response<AdminDashboardDto>>;

public sealed class GetAdminDashboardHandler(
    IApplicationDBContext db,
    IAppSettingsStore settings,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<GetAdminDashboardRequest, Response<AdminDashboardDto>>
{
    public const string TrackingStartedKey = "Kpis.RevealTrackingStartedAt";
    public const string DirectSource = "direct";
    public const string OtherSource = "other";
    private const int TopSources = 10;
    private const int ContactWindowDays = 7;

    public async Task<Response<AdminDashboardDto>> Handle(
        GetAdminDashboardRequest request,
        CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var trackingSince = await settings.GetUtcDateTimeAsync(TrackingStartedKey, cancellationToken);

        return Success(new AdminDashboardDto(
            now,
            CairoCalendar.TimeZoneId,
            trackingSince,
            await SnapshotAsync(now, cancellationToken),
            new DashboardPeriodsDto(
                await PeriodAsync(1, now, trackingSince, cancellationToken),
                await PeriodAsync(7, now, trackingSince, cancellationToken),
                await PeriodAsync(30, now, trackingSince, cancellationToken))));
    }

    private async Task<DashboardSnapshotDto> SnapshotAsync(DateTime now, CancellationToken ct)
    {
        var byType = await PublicListingQueries.Visible(db, now)
            .Join(db.Users, l => l.SellerId, u => u.Id, (_, u) => u.AccountType)
            .GroupBy(type => type)
            .Select(g => new { Type = g.Key, Count = g.Count() })
            .ToListAsync(ct);
        var merchants = byType.Where(x => x.Type == UserAccountTypes.Merchant).Sum(x => x.Count);
        var total = byType.Sum(x => x.Count);

        var awaiting = db.Listings.AsNoTracking().Where(l => l.Status == ListingStatuses.PendingReview);
        var overdue = await PendingWork.ReadAsync(db, await AlertSettings.ReadAsync(settings, ct), now, ct);

        return new DashboardSnapshotDto(
            total - merchants,
            merchants,
            total == 0 ? null : (double)merchants / total,
            await awaiting.CountAsync(ct),
            await awaiting.MinAsync(l => l.ReviewEnteredAt, ct),
            overdue.Listings.Count,
            overdue.Reports.Count,
            overdue.Proofs.Count);
    }

    /// <param name="days">Cairo calendar days, today included.</param>
    private async Task<DashboardPeriodDto> PeriodAsync(int days, DateTime now, DateTime? trackingSince, CancellationToken ct)
    {
        var firstDay = CairoCalendar.Date(now).AddDays(1 - days);
        var from = CairoCalendar.StartOfDayUtc(firstDay);

        // Deleted accounts are not counted: their campaign data is gone with them.
        var newUsers = db.Users.AsNoTracking()
            .Where(u => u.Role == UserRoles.User && u.IsEmailVerified && u.CreatedAt >= from && u.CreatedAt <= now);
        var sources = await newUsers
            .GroupBy(u => u.SignupUtmSource)
            .Select(g => new { Source = g.Key, Count = g.Count() })
            .ToListAsync(ct);
        var utm = TopUtmSources(sources.Select(s => (s.Source, s.Count)));

        var reveals = db.ListingContactReveals.AsNoTracking().Where(r => r.CreatedAt >= from && r.CreatedAt <= now);

        return new DashboardPeriodDto(
            from,
            now,
            sources.Sum(s => s.Count),
            await reveals.CountAsync(ct),
            await reveals.Select(r => new { r.ListingId, r.UserId }).Distinct().CountAsync(ct),
            await CohortAsync(firstDay, now, trackingSince, ct),
            await db.GeoWaitlist.IgnoreQueryFilters().CountAsync(w => w.CreatedAt >= from && w.CreatedAt <= now, ct),
            utm);
    }

    /// <summary>The period shifted back by the contact window, so every listing in it had its full 7 days.</summary>
    private async Task<ContactedCohortDto> CohortAsync(DateOnly firstDay, DateTime now, DateTime? trackingSince, CancellationToken ct)
    {
        if (trackingSince is not { } since)
        {
            return new ContactedCohortDto(0, 0, null);
        }

        var shifted = CairoCalendar.StartOfDayUtc(firstDay.AddDays(-ContactWindowDays));
        var from = shifted > since ? shifted : since;
        var to = now.AddDays(-ContactWindowDays);

        // Sold and deleted listings stay in the cohort.
        var cohort = db.Listings.IgnoreQueryFilters().AsNoTracking()
            .Where(l => l.FirstPublishedAt >= from && l.FirstPublishedAt <= to);
        var size = await cohort.CountAsync(ct);
        if (size == 0)
        {
            return new ContactedCohortDto(0, 0, null);
        }

        var contacted = await cohort.CountAsync(
            l => db.ListingContactReveals.Any(r => r.ListingId == l.Id && r.CreatedAt <= l.FirstPublishedAt!.Value.AddDays(ContactWindowDays)),
            ct);
        return new ContactedCohortDto(size, contacted, (double)contacted / size);
    }

    /// <summary>The ten largest sources, the rest as "other"; the counts add up to the new users.</summary>
    internal static IReadOnlyList<UtmCountDto> TopUtmSources(IEnumerable<(string? Source, int Count)> rows)
    {
        var ordered = rows
            .GroupBy(r => string.IsNullOrWhiteSpace(r.Source) ? DirectSource : r.Source.Trim(), StringComparer.Ordinal)
            .Select(g => new UtmCountDto(g.Key, g.Sum(r => r.Count)))
            .OrderByDescending(x => x.Count)
            .ThenBy(x => x.Source, StringComparer.Ordinal)
            .ToList();
        if (ordered.Count <= TopSources)
        {
            return ordered;
        }

        var top = ordered.Take(TopSources).ToList();
        var rest = ordered.Skip(TopSources).Sum(x => x.Count);
        var named = top.FindIndex(x => x.Source == OtherSource);
        if (named >= 0)
        {
            top[named] = top[named] with { Count = top[named].Count + rest };
        }
        else
        {
            top.Add(new UtmCountDto(OtherSource, rest));
        }

        return top;
    }
}
