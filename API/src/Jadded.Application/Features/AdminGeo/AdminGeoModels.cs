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

internal static class AdminGovernorateDataTableMap
{
    public static readonly DataTableFieldMap<AdminGovernorateSummaryDto> Instance =
        new DataTableFieldMap<AdminGovernorateSummaryDto>()
            .AddString("nameAr", x => x.NameAr, searchable: true)
            .AddString("nameEn", x => x.NameEn, searchable: true)
            .AddString("slug", x => x.Slug, searchable: true)
            .AddBool("isActive", x => x.IsActive)
            .AddInt("displayOrder", x => x.DisplayOrder)
            .AddInt("districtCount", x => x.DistrictCount)
            .AddInt("activeDistrictCount", x => x.ActiveDistrictCount)
            .AddInt("waitlistCount", x => x.WaitlistCount);
}
