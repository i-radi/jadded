using System.Globalization;
using System.Linq.Expressions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.AdminGeo;

/// <summary>Rules shared by the district slices (create, update, toggle).</summary>
internal static class DistrictRules
{
    public const int MaxNameLength = 120;
    public const int MaxSlugLength = 80;
    public const int MaxDisplayOrder = 9999;
    public const string SlugPattern = @"^\s*[a-z0-9]+(-[a-z0-9]+)*\s*$";

    // Egypt's bounding box.
    private const decimal _minLatitude = 22.0m;
    private const decimal _maxLatitude = 31.7m;
    private const decimal _minLongitude = 24.7m;
    private const decimal _maxLongitude = 36.9m;

    public static void AddBodyRules<T>(
        AbstractValidator<T> validator,
        Expression<Func<T, string?>> nameAr,
        Expression<Func<T, string?>> nameEn,
        Expression<Func<T, string?>> slug,
        Expression<Func<T, int>> displayOrder)
    {
        validator.RuleFor(nameAr).RequiredText("NameAr", MaxNameLength);
        validator.RuleFor(nameEn).RequiredText("NameEn", MaxNameLength);
        validator.RuleFor(slug)
            .Cascade(CascadeMode.Stop)
            .RequiredText("Slug", MaxSlugLength)
            .Matches(SlugPattern)
            .WithErrorCode("INVALID_SLUG_FORMAT")
            .WithMessage("Slug may contain only lowercase letters, digits and single hyphens between them");
        validator.RuleFor(displayOrder)
            .InclusiveBetween(0, MaxDisplayOrder)
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage($"DisplayOrder must be between 0 and {MaxDisplayOrder}");
    }

    public static Response<T>? RequireCoordinatesInEgypt<T>(ResponseHandler responses, decimal latitude, decimal longitude)
    {
        if (latitude is >= _minLatitude and <= _maxLatitude && longitude is >= _minLongitude and <= _maxLongitude)
        {
            return null;
        }

        return responses.UnprocessableEntity<T>(
            "District coordinates must be inside Egypt (latitude 22.0 to 31.7, longitude 24.7 to 36.9).",
            ApiErrorCodes.DistrictCoordinatesInvalid);
    }

    /// <summary>A district may only be activated while its governorate is active.</summary>
    public static async Task<Response<T>?> RequireActivationAllowedAsync<T>(
        IApplicationDBContext db,
        ResponseHandler responses,
        Guid governorateId,
        CancellationToken ct)
    {
        var parentIsActive = await db.Governorates
            .AsNoTracking()
            .Where(g => g.Id == governorateId)
            .Select(g => g.IsActive)
            .FirstOrDefaultAsync(ct);

        return parentIsActive
            ? null
            : responses.UnprocessableEntity<T>(
                "Parent governorate must be active before enabling a district.",
                ApiErrorCodes.GeoAreaInactive);
    }

    /// <summary>Slugs are unique across all governorates (the database index only covers one governorate).</summary>
    public static Task<bool> SlugTakenAsync(IApplicationDBContext db, string slug, Guid districtId, CancellationToken ct) =>
#pragma warning disable CA1304, CA1311, CA1862
        db.Districts.AsNoTracking().AnyAsync(d => d.Id != districtId && d.Slug.ToLower() == slug, ct);
#pragma warning restore CA1304, CA1311, CA1862

    public static Response<T> SlugDuplicate<T>(ResponseHandler responses) =>
        responses.Conflict<T>("A district with this slug already exists.", ApiErrorCodes.DistrictSlugDuplicate);

    public static string Describe(District district) =>
        string.Create(
            CultureInfo.InvariantCulture,
            $"nameAr={district.NameAr}|nameEn={district.NameEn}|slug={district.Slug}|lat={district.Latitude:0.000000}|lon={district.Longitude:0.000000}|order={district.DisplayOrder}|active={district.IsActive}");

    public static AuditLogRecord Audit(Guid actorId, string action, District district, string? oldValue, DateTime now) =>
        new()
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            Action = action,
            Target = $"district:{district.Id}",
            OldValue = oldValue,
            NewValue = Describe(district),
            CreatedAt = now,
            UpdatedAt = now,
        };

    public static AdminDistrictSummaryDto ToDto(District district, int waitlistCount) =>
        new(
            district.Id,
            district.GovernorateId,
            district.NameAr,
            district.NameEn,
            district.Slug,
            district.Latitude,
            district.Longitude,
            district.IsActive,
            district.DisplayOrder,
            waitlistCount);
}
