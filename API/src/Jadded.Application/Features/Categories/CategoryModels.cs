namespace Jadded.Application.Features.Categories;

public sealed record CategorySubcategoryDto(
    Guid Id,
    Guid ParentId,
    string NameAr,
    string NameEn,
    string Slug,
    string? Icon,
    string AttributeSchemaJson,
    decimal MinAllowedPriceEgp,
    decimal AutoApproveMaxPriceEgp,
    bool ForceAdminReview,
    int DisplayOrder);

public sealed record CategoryTreeDto(
    Guid Id,
    Guid? ParentId,
    string NameAr,
    string NameEn,
    string Slug,
    string? Icon,
    string AttributeSchemaJson,
    decimal MinAllowedPriceEgp,
    decimal AutoApproveMaxPriceEgp,
    bool ForceAdminReview,
    int DisplayOrder,
    List<CategorySubcategoryDto> Subcategories);
