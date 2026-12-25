using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Application.Features.Geo;
using Jadded.Domain.Categories;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Listings;

internal sealed record ValidatedListingDependencies(
    Category Category,
    Governorate Governorate,
    District District);

internal static class ListingMapper
{
    public static async Task<ListingDetailDto?> LoadDetailAsync(
        IApplicationDBContext db,
        Guid listingId,
        DateTime now,
        CancellationToken ct)
    {
        var listing = await db.Listings
            .AsNoTracking()
            .FirstOrDefaultAsync(l => l.Id == listingId, ct);

        if (listing is null)
        {
            return null;
        }

        var seller = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == listing.SellerId, ct);

        var category = await db.Categories
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == listing.CategoryId, ct);

        var governorate = await db.Governorates
            .AsNoTracking()
            .FirstOrDefaultAsync(g => g.Id == listing.GovernorateId, ct);

        var district = await db.Districts
            .AsNoTracking()
            .FirstOrDefaultAsync(d => d.Id == listing.DistrictId, ct);

        var photos = await db.ListingPhotos
            .AsNoTracking()
            .Where(p => p.ListingId == listing.Id)
            .OrderBy(p => p.SortOrder)
            .Select(p => new ListingPhotoDto(
                p.Id,
                p.StorageKey,
                p.Url,
                p.SortOrder,
                p.IsCover,
                p.ContentType,
                p.SizeBytes,
                p.ThumbnailUrl))
            .ToListAsync(ct);

        var isFeatured = listing.IsFeatured && await LaunchSettings.IsPaidPlansEnabledAsync(db, ct);

        var detail = new ListingDetailDto(
            listing.Id,
            listing.SellerId,
            seller?.FullName ?? string.Empty,
            seller?.PhoneNumber,
            seller?.AccountType ?? UserAccountTypes.Individual,
            seller?.ShowroomName,
            seller?.IsVerifiedMerchant ?? false,
            listing.CategoryId,
            category?.NameAr ?? string.Empty,
            category?.NameEn ?? string.Empty,
            listing.GovernorateId,
            governorate?.NameAr ?? string.Empty,
            governorate?.NameEn ?? string.Empty,
            listing.DistrictId,
            district?.NameAr ?? string.Empty,
            district?.NameEn ?? string.Empty,
            listing.Title,
            listing.Description,
            listing.PriceEgp,
            listing.IsNegotiable,
            listing.Condition,
            listing.DefectDescription,
            listing.HasDelivery,
            isFeatured,
            listing.AttributesJson,
            listing.Status,
            listing.ModerationNote,
            listing.RejectionSource,
            listing.ApprovedAt,
            listing.ExpiresAt,
            listing.SoldAt,
            listing.CreatedAt,
            photos,
            ListingLifecycle.CanRenew(listing.Status, listing.ExpiresAt, now),
            ListingLifecycle.CanReactivate(listing.Status, listing.SoldAt, now),
            ListingLifecycle.CanResubmit(listing.Status, listing.RejectionSource));

        return await ListingVideos.DescribeAsync(db, detail, ct);
    }

    public static ListingDetailDto ToDetailDto(
        Listing listing,
        User seller,
        Category category,
        Governorate governorate,
        District district,
        List<ListingPhotoDto> photos,
        bool isFeatured,
        DateTime now) =>
        new(
            listing.Id,
            seller.Id,
            seller.FullName,
            seller.PhoneNumber,
            seller.AccountType,
            seller.ShowroomName,
            seller.IsVerifiedMerchant,
            category.Id,
            category.NameAr,
            category.NameEn,
            governorate.Id,
            governorate.NameAr,
            governorate.NameEn,
            district.Id,
            district.NameAr,
            district.NameEn,
            listing.Title,
            listing.Description,
            listing.PriceEgp,
            listing.IsNegotiable,
            listing.Condition,
            listing.DefectDescription,
            listing.HasDelivery,
            isFeatured,
            listing.AttributesJson,
            listing.Status,
            listing.ModerationNote,
            listing.RejectionSource,
            listing.ApprovedAt,
            listing.ExpiresAt,
            listing.SoldAt,
            listing.CreatedAt,
            photos,
            ListingLifecycle.CanRenew(listing.Status, listing.ExpiresAt, now),
            ListingLifecycle.CanReactivate(listing.Status, listing.SoldAt, now),
            ListingLifecycle.CanResubmit(listing.Status, listing.RejectionSource));

    public static async Task<(ValidatedListingDependencies? Deps, Response<T>? Error)> ValidateListingRulesAsync<T>(
        IApplicationDBContext db,
        ResponseHandler responses,
        Guid categoryId,
        Guid districtId,
        decimal priceEgp,
        string condition,
        string? defectDescription,
        string attributesJson,
        CancellationToken ct)
    {
        var trimmedDefect = string.IsNullOrWhiteSpace(defectDescription)
            ? null
            : defectDescription.Trim();

        if (string.Equals(condition, ListingConditions.NeedsMaintenance, StringComparison.Ordinal)
            && (trimmedDefect is null || trimmedDefect.Length < 10))
        {
            return (null, responses.UnprocessableEntity<T>(
                "DefectDescription of at least 10 characters is required when condition is NeedsMaintenance.",
                ApiErrorCodes.DefectDescriptionRequired));
        }

        var category = await db.Categories
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == categoryId, ct);

        if (category is null)
        {
            return (null, responses.NotFound<T>("Category not found.", ApiErrorCodes.CategoryNotFound));
        }

        if (category.ParentId is null)
        {
            return (null, responses.UnprocessableEntity<T>(
                "Listings must belong to a leaf subcategory.",
                ApiErrorCodes.CategoryLeafRequired));
        }

        var parentCategory = await db.Categories
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == category.ParentId.Value, ct);

        if (!category.IsActive || parentCategory is null || !parentCategory.IsActive)
        {
            return (null, responses.UnprocessableEntity<T>(
                "Selected category is inactive.",
                ApiErrorCodes.CategoryInactive));
        }

        var minPrice = ListingPriceFloorHelper.GetEffectiveMinimumPrice(
            category,
            parentCategory.Slug,
            condition);

        if (priceEgp < minPrice)
        {
            return (null, responses.UnprocessableEntity<T>(
                $"PriceEgp must be at least {minPrice} EGP for this category and condition.",
                ApiErrorCodes.CategoryPriceBelowMinimum));
        }

        var geoError = await GeoGuards.RequireActiveDistrictAsync<T>(db, responses, districtId, ct);
        if (geoError is not null)
        {
            return (null, geoError);
        }

        var district = await db.Districts
            .AsNoTracking()
            .FirstAsync(d => d.Id == districtId, ct);

        var governorate = await db.Governorates
            .AsNoTracking()
            .FirstAsync(g => g.Id == district.GovernorateId, ct);

        var attrError = ListingAttributeValidator.Validate(category.AttributeSchemaJson, attributesJson);
        if (attrError is not null)
        {
            return (null, responses.UnprocessableEntity<T>(attrError, ApiErrorCodes.ListingAttributesInvalid));
        }

        return (new ValidatedListingDependencies(category, governorate, district), null);
    }

    public static Response<T>? ValidatePhotos<T>(
        ResponseHandler responses,
        Guid sellerId,
        List<ListingPhotoInput>? photos)
    {
        var list = photos ?? [];
        if (list.Count < CreateListingHandler.MinPhotos || list.Count > CreateListingHandler.MaxPhotos)
        {
            return responses.UnprocessableEntity<T>(
                $"Between {CreateListingHandler.MinPhotos} and {CreateListingHandler.MaxPhotos} photos are required.",
                ApiErrorCodes.ListingMinPhotosRequired);
        }

        var expectedPrefix = $"listings/{sellerId:N}/";
        var seenStorageKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var photo in list)
        {
            if (string.IsNullOrWhiteSpace(photo.StorageKey)
                || !photo.StorageKey.StartsWith(expectedPrefix, StringComparison.Ordinal))
            {
                return responses.UnprocessableEntity<T>(
                    "All photo storage keys must belong to the authenticated seller.",
                    ApiErrorCodes.InvalidFileType);
            }

            // The column sizes of listing_photos; longer values would fail in the database.
            if (photo.StorageKey.Trim().Length > 512
                || photo.Url?.Trim().Length > 1024
                || photo.ContentType?.Trim().Length > 64)
            {
                return responses.UnprocessableEntity<T>("A photo value is too long.", ApiErrorCodes.InvalidFileType);
            }

            if (!seenStorageKeys.Add(photo.StorageKey.Trim()))
            {
                return responses.UnprocessableEntity<T>(
                    "Duplicate photo storage keys are not allowed in the same listing.",
                    ApiErrorCodes.InvalidFileType);
            }
        }

        return null;
    }

    public static List<ListingPhotoDto> WithThumbnails(List<ListingPhotoDto> dtos, List<ListingPhoto> entities) =>
        [.. dtos.Select(d => d with { ThumbnailUrl = entities.Find(e => e.Id == d.Id)?.ThumbnailUrl })];

    public static (List<ListingPhoto> Entities, List<ListingPhotoDto> Dtos) BuildNormalizedPhotos(
        Guid listingId,
        List<ListingPhotoInput> photos,
        DateTime now)
    {
        var coverIndex = photos.FindIndex(p => p.IsCover);
        if (coverIndex < 0)
        {
            coverIndex = 0;
        }

        var entities = new List<ListingPhoto>(photos.Count);
        var dtos = new List<ListingPhotoDto>(photos.Count);
        for (var i = 0; i < photos.Count; i++)
        {
            var input = photos[i];
            var photo = new ListingPhoto
            {
                Id = Guid.NewGuid(),
                ListingId = listingId,
                StorageKey = input.StorageKey.Trim(),
                Url = input.Url.Trim(),
                SortOrder = i,
                IsCover = i == coverIndex,
                ContentType = string.IsNullOrWhiteSpace(input.ContentType) ? "image/jpeg" : input.ContentType.Trim(),
                SizeBytes = Math.Max(0, input.SizeBytes),
                CreatedAt = now,
                UpdatedAt = now,
            };

            entities.Add(photo);
            dtos.Add(new ListingPhotoDto(
                photo.Id,
                photo.StorageKey,
                photo.Url,
                photo.SortOrder,
                photo.IsCover,
                photo.ContentType,
                photo.SizeBytes,
                photo.ThumbnailUrl));
        }

        return (entities, dtos);
    }
}
