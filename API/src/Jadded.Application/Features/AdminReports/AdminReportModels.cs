using Jadded.Application.Common;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.AdminReports;

public sealed record AdminReportSummaryDto(
    Guid Id,
    Guid ListingId,
    string ListingTitle,
    string ListingStatus,
    decimal ListingPriceEgp,
    Guid SellerId,
    string SellerName,
    Guid ReporterId,
    string ReporterName,
    string Reason,
    string? Details,
    string Status,
    int OpenReportsCount,
    Guid? ResolvedBy,
    DateTime? ResolvedAt,
    string? ResolutionNote,
    DateTime CreatedAt);

public sealed record ResolveReportsBody(string? Note = null);

public sealed record ResolveReportsResponse(
    Guid ListingId,
    string ListingStatus,
    int ResolvedCount,
    string Resolution);

internal static class AdminReportDataTableMap
{
    public static readonly DataTableFieldMap<ListingReport> Instance =
        new DataTableFieldMap<ListingReport>()
            .AddDateTime("createdAt", x => x.CreatedAt)
            .AddString("status", x => x.Status)
            .AddString("reason", x => x.Reason)
            .AddGuid("listingId", x => x.ListingId)
            .AddGuid("reporterId", x => x.ReporterId);
}
