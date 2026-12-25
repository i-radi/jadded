using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.AdminAudit;
using Jadded.Application.Features.Config;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.AdminListings;

public sealed record AdminListingReportDto(
    Guid Id,
    Guid ReporterId,
    string? ReporterName,
    string Reason,
    string? Details,
    string Status,
    Guid? ResolvedBy,
    DateTime? ResolvedAt,
    string? ResolutionNote,
    DateTime CreatedAt);

public sealed record AdminListingDetailDto : ListingDetailDto
{
    public AdminListingDetailDto(ListingDetailDto listing)
        : base(listing)
    {
    }

    public required string SellerEmail { get; init; }
    public required bool IsDeleted { get; init; }
    public required DateTime? DeletedAt { get; init; }
    public required DateTime? FirstPublishedAt { get; init; }
    public required int ViewCount { get; init; }
    public required int PhoneClickCount { get; init; }
    public required int WhatsAppClickCount { get; init; }
    public required IReadOnlyList<AdminListingReportDto> Reports { get; init; }
    public required IReadOnlyList<AdminAuditEntryDto> History { get; init; }
}

public sealed record GetAdminListingRequest(Guid Id) : IRequest<Response<AdminListingDetailDto>>;

/// <summary>Read-only view of one listing in any status, deleted ones included. Counts no view.</summary>
public sealed class GetAdminListingHandler(IApplicationDBContext db, TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<GetAdminListingRequest, Response<AdminListingDetailDto>>
{
    public async Task<Response<AdminListingDetailDto>> Handle(
        GetAdminListingRequest request,
        CancellationToken cancellationToken)
    {
        // Filters are ignored for every set from here on, so deleted rows are excluded by hand below.
        var listing = await db.Listings
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(l => l.Id == request.Id, cancellationToken);
        if (listing is null)
        {
            return NotFound<AdminListingDetailDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        var seller = await db.Users.IgnoreQueryFilters().AsNoTracking()
            .FirstAsync(u => u.Id == listing.SellerId, cancellationToken);
        var category = await db.Categories.IgnoreQueryFilters().AsNoTracking()
            .FirstAsync(c => c.Id == listing.CategoryId, cancellationToken);
        var governorate = await db.Governorates.IgnoreQueryFilters().AsNoTracking()
            .FirstAsync(g => g.Id == listing.GovernorateId, cancellationToken);
        var district = await db.Districts.IgnoreQueryFilters().AsNoTracking()
            .FirstAsync(d => d.Id == listing.DistrictId, cancellationToken);

        var photos = await db.ListingPhotos.IgnoreQueryFilters().AsNoTracking()
            .Where(p => p.ListingId == listing.Id && (listing.IsDeleted || !p.IsDeleted))
            .OrderBy(p => p.SortOrder)
            .Select(p => new ListingPhotoDto(p.Id, p.StorageKey, p.Url, p.SortOrder, p.IsCover, p.ContentType, p.SizeBytes, p.ThumbnailUrl))
            .ToListAsync(cancellationToken);

        var reports = await db.ListingReports.IgnoreQueryFilters().AsNoTracking()
            .Where(r => r.ListingId == listing.Id && !r.IsDeleted)
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new AdminListingReportDto(
                r.Id,
                r.ReporterId,
                db.Users.Where(u => u.Id == r.ReporterId && !u.IsDeleted).Select(u => u.FullName).FirstOrDefault(),
                r.Reason,
                r.Details,
                r.Status,
                r.ResolvedBy,
                r.ResolvedAt,
                r.ResolutionNote,
                r.CreatedAt))
            .ToListAsync(cancellationToken);

        var target = $"listing:{listing.Id}";
        var rows = await db.AuditLogs.AsNoTracking()
            .Where(a => a.Target == target)
            .OrderByDescending(a => a.CreatedAt)
            .ToListAsync(cancellationToken);
        var history = await AdminAuditMapper.ToDtosAsync(db, rows, cancellationToken);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var isFeatured = listing.IsFeatured && await LaunchSettings.IsPaidPlansEnabledAsync(db, cancellationToken);
        var detail = ListingMapper.ToDetailDto(listing, seller, category, governorate, district, photos, isFeatured, now);
        if (listing.Status == ListingStatuses.Approved && listing.ExpiresAt <= now)
        {
            detail = detail with { Status = ListingStatuses.Expired };
        }

        detail = await ListingVideos.DescribeAsync(db, detail, cancellationToken);
        return Success(new AdminListingDetailDto(detail)
        {
            SellerEmail = seller.Email,
            IsDeleted = listing.IsDeleted,
            DeletedAt = listing.DeletedAt,
            FirstPublishedAt = listing.FirstPublishedAt,
            ViewCount = listing.ViewCount,
            PhoneClickCount = listing.PhoneClickCount,
            WhatsAppClickCount = listing.WhatsAppClickCount,
            Reports = reports,
            History = history,
        });
    }
}
