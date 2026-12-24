using Jadded.Application.Common;

namespace Jadded.Application.Features.AdminGeo;

public sealed record AdminGovernorateSummaryDto(
    Guid Id,
    string NameAr,
    string NameEn,
    string Slug,
    decimal Latitude,
    decimal Longitude,
    bool IsActive,
    int DisplayOrder,
    int DistrictCount,
    int ActiveDistrictCount,
    int WaitlistCount);

public sealed record AdminDistrictSummaryDto(
    Guid Id,
    Guid GovernorateId,
    string NameAr,
    string NameEn,
    string Slug,
    decimal Latitude,
    decimal Longitude,
    bool IsActive,
    int DisplayOrder,
    int WaitlistCount);

public sealed record ToggleGovernorateBody(bool IsActive);

public sealed record ToggleDistrictBody(bool IsActive);

public sealed record UpdateDistrictBody(
    string NameAr,
    string NameEn,
    string Slug,
    decimal Latitude,
    decimal Longitude,
    int DisplayOrder,
    bool IsActive);

internal sealed class AdminGovernorateQueryRow
{
    public Guid Id { get; init; }
    public string NameAr { get; init; } = string.Empty;
    public string NameEn { get; init; } = string.Empty;
    public string Slug { get; init; } = string.Empty;
    public decimal Latitude { get; init; }
    public decimal Longitude { get; init; }
    public bool IsActive { get; init; }
    public int DisplayOrder { get; init; }
    public int DistrictCount { get; init; }
    public int ActiveDistrictCount { get; init; }
    public int WaitlistCount { get; init; }

    public AdminGovernorateSummaryDto ToDto() =>
        new(
            Id,
            NameAr,
            NameEn,
            Slug,
            Latitude,
            Longitude,
            IsActive,
            DisplayOrder,
            DistrictCount,
            ActiveDistrictCount,
            WaitlistCount);
}

internal static class AdminGovernorateDataTableMap
{
    public static readonly DataTableFieldMap<AdminGovernorateQueryRow> Instance =
        new DataTableFieldMap<AdminGovernorateQueryRow>()
            .AddString("nameAr", x => x.NameAr, searchable: true)
            .AddString("nameEn", x => x.NameEn, searchable: true)
            .AddString("slug", x => x.Slug, searchable: true)
            .AddBool("isActive", x => x.IsActive)
            .AddInt("displayOrder", x => x.DisplayOrder)
            .AddInt("districtCount", x => x.DistrictCount)
            .AddInt("activeDistrictCount", x => x.ActiveDistrictCount)
            .AddInt("waitlistCount", x => x.WaitlistCount);
}
