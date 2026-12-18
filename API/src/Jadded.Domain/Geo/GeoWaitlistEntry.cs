using Jadded.Domain.Commons;

namespace Jadded.Domain.Geo;

public sealed class GeoWaitlistEntry : BaseSoftDeleteAuditableEntity<Guid>
{
    public Guid GovernorateId { get; set; }
    public Guid? DistrictId { get; set; }
    public Guid? UserId { get; set; }
    public string? PhoneNumber { get; set; }
    public string? Email { get; set; }
}
