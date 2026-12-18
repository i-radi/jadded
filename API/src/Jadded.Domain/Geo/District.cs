using Jadded.Domain.Commons;

namespace Jadded.Domain.Geo;

public sealed class District : BaseSoftDeleteAuditableEntity<Guid>
{
    public Guid GovernorateId { get; set; }
    public string NameAr { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public decimal Latitude { get; set; }
    public decimal Longitude { get; set; }
    public bool IsActive { get; set; }
    public int DisplayOrder { get; set; } = 100;
}
