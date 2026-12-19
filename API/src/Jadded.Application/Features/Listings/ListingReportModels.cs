namespace Jadded.Application.Features.Listings;

public sealed record CreateListingReportBody(
    string Reason,
    string? Details = null);

public sealed record CreateListingReportResponse(
    Guid Id,
    Guid ListingId,
    string Status,
    bool AutoHidden,
    int OpenReportsCount);
