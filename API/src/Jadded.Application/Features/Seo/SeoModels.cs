namespace Jadded.Application.Features.Seo;

public sealed record SeoCategoryDto(
    Guid Id,
    string Slug,
    string? ParentSlug,
    string NameAr,
    string NameEn,
    int Count,
    DateTime LastModified);

public sealed record SeoGovernorateDto(Guid Id, string Slug, string NameAr, string NameEn);

public sealed record SeoDistrictDto(
    Guid Id,
    string Slug,
    string NameAr,
    string NameEn,
    int Count,
    DateTime LastModified,
    SeoGovernorateDto Governorate);

public sealed record SeoComboDto(string CategorySlug, string DistrictSlug, int Count, DateTime LastModified);

public sealed record SeoLandingDto(
    IReadOnlyList<SeoCategoryDto> Categories,
    IReadOnlyList<SeoDistrictDto> Districts,
    IReadOnlyList<SeoComboDto> Combos);

public sealed record SeoResolveDto(
    Guid? CategoryId,
    string? CategoryNameAr,
    string? CategoryNameEn,
    Guid? DistrictId,
    string? DistrictNameAr,
    string? DistrictNameEn,
    string? CanonicalCategorySlug,
    string? CanonicalDistrictSlug,
    int Count);

public sealed record SeoListingDto(Guid Id, DateTime UpdatedAt);
