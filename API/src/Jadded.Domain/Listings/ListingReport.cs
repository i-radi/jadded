using Jadded.Domain.Commons;

namespace Jadded.Domain.Listings;

public sealed class ListingReport : BaseSoftDeleteAuditableEntity<Guid>
{
    public Guid ListingId { get; set; }
    public Guid ReporterId { get; set; }
    public string Reason { get; set; } = ListingReportReasons.FakePrice;
    public string? Details { get; set; }
    public string Status { get; set; } = ListingReportStatuses.Open;
    public Guid? ResolvedBy { get; set; }
    public DateTime? ResolvedAt { get; set; }
    public string? ResolutionNote { get; set; }
}
