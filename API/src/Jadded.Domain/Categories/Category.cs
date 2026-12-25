using Jadded.Domain.Commons;

namespace Jadded.Domain.Categories;

public sealed class Category : BaseSoftDeleteAuditableEntity<Guid>
{
    public Guid? ParentId { get; set; }
    public string NameAr { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string? Icon { get; set; }
    public string AttributeSchemaJson { get; set; } = "{\"fields\":[]}";
    public decimal MinAllowedPriceEgp { get; set; }
    public decimal AutoApproveMaxPriceEgp { get; set; }
    public bool ForceAdminReview { get; set; }
    public bool AllowsVideo { get; set; }
    public bool IsActive { get; set; } = true;
    public int DisplayOrder { get; set; } = 100;
}
