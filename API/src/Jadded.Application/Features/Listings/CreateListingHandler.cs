using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Auth;
using Jadded.Application.Features.Geo;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.Listings;

public sealed record CreateListingRequest(
    Guid CategoryId,
    Guid DistrictId,
    string Title,
    string Description,
    decimal PriceEgp,
    bool IsNegotiable,
    string Condition,
    string? DefectDescription,
    bool HasDelivery,
    string AttributesJson,
    List<ListingPhotoInput> Photos)
    : IRequest<Response<ListingDetailDto>>, IIdempotentRequest, ITransactionalRequest
{
    public bool IsIdempotencyKeyRequired => false;
    public string GetLockKey(ICurrentUser currentUser) => $"listing-create:{currentUser.Id:N}";
}

public sealed class CreateListingRequestValidator : AbstractValidator<CreateListingRequest>
{
    public CreateListingRequestValidator()
    {
        RuleFor(x => x.CategoryId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.DistrictId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Title)
            .RequiredText("Title", 120)
            .MinimumLength(5).WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Title must be at least 5 characters.");
        RuleFor(x => x.Description)
            .RequiredText("Description", 3000)
            .MinimumLength(10).WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Description must be at least 10 characters.");
        RuleFor(x => x.PriceEgp)
            .GreaterThan(0).WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("PriceEgp must be greater than 0.");
        RuleFor(x => x.Condition)
            .Must(ListingConditions.IsValid)
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Condition must be NewSealed, LikeNew, UsedGood, or NeedsMaintenance.");
        RuleFor(x => x.DefectDescription)
            .MaximumLength(1000).WithErrorCode(ApiErrorCodes.ValidationError)
            .When(x => x.DefectDescription is not null);
    }
}

public sealed class CreateListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    ISellerQuotaProvider quotaProvider,
    IRequestHeaderAccessor headerAccessor,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<CreateListingRequest, Response<ListingDetailDto>>
{
    public const int MinPhotos = 3;
    public const int MaxPhotos = 8;

    public async Task<Response<ListingDetailDto>> Handle(
        CreateListingRequest request,
        CancellationToken cancellationToken)
    {
        var seller = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == currentUser.Id, cancellationToken);

        if (seller is null)
        {
            return NotFound<ListingDetailDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        // 1. Phone onboarding gate
        var phoneError = UserProfileGuards.RequirePhone<ListingDetailDto>(this, seller);
        if (phoneError is not null)
        {
            return phoneError;
        }

        // 2. Seller quota check
        var quota = await quotaProvider.GetQuotaAsync(seller.Id, cancellationToken);
        var activeCount = await db.Listings
            .AsNoTracking()
            .CountAsync(
                l => l.SellerId == seller.Id && ListingStatuses.QuotaConsuming.Contains(l.Status),
                cancellationToken);

        if (activeCount >= quota.MaxActiveListings)
        {
            return Forbidden<ListingDetailDto>(
                $"Active listing quota reached ({quota.MaxActiveListings}).",
                ApiErrorCodes.ListingQuotaExceeded);
        }

        // 3. Photos validation (3..8, owned non-duplicate storage keys; cover normalized to first marked or index 0)
        var photos = request.Photos ?? [];
        if (photos.Count < MinPhotos || photos.Count > MaxPhotos)
        {
            return UnprocessableEntity<ListingDetailDto>(
                $"Between {MinPhotos} and {MaxPhotos} photos are required.",
                ApiErrorCodes.ListingMinPhotosRequired);
        }

        var expectedPrefix = $"listings/{seller.Id:N}/";
        var seenStorageKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var photo in photos)
        {
            if (string.IsNullOrWhiteSpace(photo.StorageKey)
                || !photo.StorageKey.StartsWith(expectedPrefix, StringComparison.Ordinal))
            {
                return UnprocessableEntity<ListingDetailDto>(
                    "All photo storage keys must belong to the authenticated seller.",
                    ApiErrorCodes.InvalidFileType);
            }

            if (!seenStorageKeys.Add(photo.StorageKey.Trim()))
            {
                return UnprocessableEntity<ListingDetailDto>(
                    "Duplicate photo storage keys are not allowed in the same listing.",
                    ApiErrorCodes.InvalidFileType);
            }
        }

        // 4. NeedsMaintenance defect description check
        var trimmedDefect = string.IsNullOrWhiteSpace(request.DefectDescription)
            ? null
            : request.DefectDescription.Trim();

        if (string.Equals(request.Condition, ListingConditions.NeedsMaintenance, StringComparison.Ordinal)
            && (trimmedDefect is null || trimmedDefect.Length < 10))
        {
            return UnprocessableEntity<ListingDetailDto>(
                "DefectDescription of at least 10 characters is required when condition is NeedsMaintenance.",
                ApiErrorCodes.DefectDescriptionRequired);
        }

        // 5. Category checks
        var category = await db.Categories
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == request.CategoryId, cancellationToken);

        if (category is null)
        {
            return NotFound<ListingDetailDto>("Category not found.", ApiErrorCodes.CategoryNotFound);
        }

        if (category.ParentId is null)
        {
            return UnprocessableEntity<ListingDetailDto>(
                "Listings must belong to a leaf subcategory.",
                ApiErrorCodes.CategoryLeafRequired);
        }

        var parentCategory = await db.Categories
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == category.ParentId.Value, cancellationToken);

        if (!category.IsActive || parentCategory is null || !parentCategory.IsActive)
        {
            return UnprocessableEntity<ListingDetailDto>(
                "Selected category is inactive.",
                ApiErrorCodes.CategoryInactive);
        }

        // 6. Price floor check
        var minPrice = ListingPriceFloorHelper.GetEffectiveMinimumPrice(
            category,
            parentCategory.Slug,
            request.Condition);

        if (request.PriceEgp < minPrice)
        {
            return UnprocessableEntity<ListingDetailDto>(
                $"PriceEgp must be at least {minPrice} EGP for this category and condition.",
                ApiErrorCodes.CategoryPriceBelowMinimum);
        }

        // 7. Geo active district check & derive GovernorateId
        var geoError = await GeoGuards.RequireActiveDistrictAsync<ListingDetailDto>(
            db,
            this,
            request.DistrictId,
            cancellationToken);

        if (geoError is not null)
        {
            return geoError;
        }

        var district = await db.Districts
            .AsNoTracking()
            .FirstAsync(d => d.Id == request.DistrictId, cancellationToken);

        var governorate = await db.Governorates
            .AsNoTracking()
            .FirstAsync(g => g.Id == district.GovernorateId, cancellationToken);

        // 8. Category dynamic attribute schema validation
        var attrError = ListingAttributeValidator.Validate(category.AttributeSchemaJson, request.AttributesJson);
        if (attrError is not null)
        {
            return UnprocessableEntity<ListingDetailDto>(attrError, ApiErrorCodes.ListingAttributesInvalid);
        }

        // 9. Persist listing + photos + audit log
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var rawIdempotencyKey = headerAccessor.GetHeader(IIdempotentRequest.IdempotencyKeyHeader);
        var idempotencyKey = string.IsNullOrWhiteSpace(rawIdempotencyKey) ? null : rawIdempotencyKey.Trim();
        if (idempotencyKey is not null && idempotencyKey.Length > 128)
        {
            idempotencyKey = idempotencyKey[..128];
        }

        var listing = new Listing
        {
            Id = Guid.NewGuid(),
            SellerId = seller.Id,
            CategoryId = category.Id,
            GovernorateId = governorate.Id,
            DistrictId = district.Id,
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            PriceEgp = request.PriceEgp,
            IsNegotiable = request.IsNegotiable,
            Condition = request.Condition,
            DefectDescription = trimmedDefect,
            HasDelivery = request.HasDelivery,
            IsFeatured = false,
            AttributesJson = string.IsNullOrWhiteSpace(request.AttributesJson) ? "{}" : request.AttributesJson.Trim(),
            Status = ListingStatuses.PendingReview,
            ApprovedAt = null,
            ExpiresAt = null,
            IdempotencyKey = idempotencyKey,
            CreatedAt = now,
            UpdatedAt = now,
        };

        var coverIndex = photos.FindIndex(p => p.IsCover);
        if (coverIndex < 0)
        {
            coverIndex = 0;
        }

        var photoDtos = new List<ListingPhotoDto>(photos.Count);
        for (var i = 0; i < photos.Count; i++)
        {
            var input = photos[i];
            var isCover = i == coverIndex;
            var photo = new ListingPhoto
            {
                Id = Guid.NewGuid(),
                ListingId = listing.Id,
                StorageKey = input.StorageKey.Trim(),
                Url = input.Url.Trim(),
                SortOrder = i,
                IsCover = isCover,
                ContentType = string.IsNullOrWhiteSpace(input.ContentType) ? "image/jpeg" : input.ContentType.Trim(),
                SizeBytes = Math.Max(0, input.SizeBytes),
                CreatedAt = now,
                UpdatedAt = now,
            };

            listing.Photos.Add(photo);
            photoDtos.Add(new ListingPhotoDto(
                photo.Id,
                photo.StorageKey,
                photo.Url,
                photo.SortOrder,
                photo.IsCover,
                photo.ContentType,
                photo.SizeBytes));
        }

        db.Listings.Add(listing);
        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = seller.Id,
            Action = "LISTING_CREATED",
            Target = $"listing:{listing.Id}",
            NewValue = $"{listing.Status}|price={listing.PriceEgp}|condition={listing.Condition}",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        return Created(new ListingDetailDto(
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
            listing.IsFeatured,
            listing.AttributesJson,
            listing.Status,
            listing.ModerationNote,
            listing.ApprovedAt,
            listing.ExpiresAt,
            listing.SoldAt,
            listing.CreatedAt,
            photoDtos));
    }
}
