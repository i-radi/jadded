using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Auth;
using Jadded.Application.Features.Subscriptions;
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
    List<ListingPhotoInput> Photos,
    Guid? VideoId = null)
    : IRequest<Response<ListingDetailDto>>, IIdempotentRequest, ITransactionalRequest
{
    public bool IsIdempotencyKeyRequired => false;
    public string GetLockKey(ICurrentUser currentUser) => ListingSlots.LockKey(currentUser.Id);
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

public sealed partial class CreateListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    ISellerQuotaProvider quotaProvider,
    IAppSettingsStore settings,
    IListingNotificationDispatcher notifier,
    IRequestHeaderAccessor headerAccessor,
    TimeProvider timeProvider,
    ILogger<CreateListingHandler> logger,
    IFileStorage fileStorage)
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

        // 1b. WhatsApp phone verification, only while the Admin flag is on
        if (!seller.IsPhoneVerified
            && await settings.GetBoolAsync(SubscriptionSettingKeys.RequireWhatsAppOtpOnFirstListing, false, cancellationToken))
        {
            return Forbidden<ListingDetailDto>(
                "Verify your phone number on WhatsApp to publish a listing.",
                ApiErrorCodes.PhoneVerificationRequired);
        }

        // 2. Seller quota check
        var quota = await quotaProvider.GetQuotaAsync(seller.Id, cancellationToken);
        var activeCount = await db.Listings
            .AsNoTracking()
            .CountAsync(
                ListingLifecycle.OccupiesSlot(seller.Id, timeProvider.GetUtcNow().UtcDateTime),
                cancellationToken);

        if (quota.IsReached(activeCount))
        {
            return Forbidden<ListingDetailDto>(
                $"You have reached the limit of {quota.MaxActiveListings} active listings.",
                ApiErrorCodes.ListingQuotaExceeded);
        }

        // 3. Photos validation (3..8, owned non-duplicate storage keys; cover normalized to first marked or index 0)
        var photos = request.Photos ?? [];
        var photoError = ListingMapper.ValidatePhotos<ListingDetailDto>(this, seller.Id, photos);
        if (photoError is not null)
        {
            return photoError;
        }

        // 4-8. Condition defect, category, price floor, active district, and attribute schema checks
        var (deps, ruleError) = await ListingMapper.ValidateListingRulesAsync<ListingDetailDto>(
            db,
            this,
            request.CategoryId,
            request.DistrictId,
            request.PriceEgp,
            request.Condition,
            request.DefectDescription,
            request.AttributesJson,
            cancellationToken);

        if (ruleError is not null || deps is null)
        {
            return ruleError!;
        }

        var (video, videoError) = await ListingVideos.ChooseAsync<ListingDetailDto>(
            db, this, seller.Id, listingId: null, request.VideoId, current: null, deps.Category, categoryChanged: false, cancellationToken);
        if (videoError is not null)
        {
            return videoError;
        }

        var trimmedDefect = string.IsNullOrWhiteSpace(request.DefectDescription)
            ? null
            : request.DefectDescription.Trim();

        // 9. Hybrid moderation evaluation
        var isEstablishedSeller = await ListingModerationPolicy.IsEstablishedSellerAsync(
            db,
            seller.Id,
            null,
            cancellationToken);

        var decision = ListingModerationPolicy.Evaluate(
            deps.Category,
            request.PriceEgp,
            seller.IsVerifiedMerchant,
            isEstablishedSeller);

        // A listing with a new video is always looked at.
        if (video is not null)
        {
            decision = new ModerationDecision(ListingStatuses.PendingReview, false, ListingVideos.ReviewReason);
        }

        // 10. Persist listing + photos + audit log
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var rawIdempotencyKey = headerAccessor.GetHeader(IIdempotentRequest.IdempotencyKeyHeader);
        var idempotencyKey = string.IsNullOrWhiteSpace(rawIdempotencyKey) ? null : rawIdempotencyKey.Trim();
        if (idempotencyKey is not null && idempotencyKey.Length > 128)
        {
            idempotencyKey = idempotencyKey[..128];
        }

        DateTime? approvedAt = decision.AutoApproved ? now : null;
        DateTime? expiresAt = decision.AutoApproved ? now.AddDays(quota.ListingDurationDays) : null;

        var listing = new Listing
        {
            Id = Guid.NewGuid(),
            SellerId = seller.Id,
            CategoryId = deps.Category.Id,
            GovernorateId = deps.Governorate.Id,
            DistrictId = deps.District.Id,
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            PriceEgp = request.PriceEgp,
            IsNegotiable = request.IsNegotiable,
            Condition = request.Condition,
            DefectDescription = trimmedDefect,
            HasDelivery = request.HasDelivery,
            IsFeatured = false,
            AttributesJson = string.IsNullOrWhiteSpace(request.AttributesJson) ? "{}" : request.AttributesJson.Trim(),
            Status = decision.Status,
            ApprovedAt = approvedAt,
            FirstPublishedAt = approvedAt,
            ExpiresAt = expiresAt,
            ReviewEnteredAt = decision.Status == ListingStatuses.PendingReview ? now : null,
            IdempotencyKey = idempotencyKey,
            CreatedAt = now,
            UpdatedAt = now,
        };

        var (photoEntities, photoDtos) = ListingMapper.BuildNormalizedPhotos(listing.Id, photos, now);
        await ListingThumbnails.AttachAsync(fileStorage, photoEntities, cancellationToken);
        photoDtos = ListingMapper.WithThumbnails(photoDtos, photoEntities);
        foreach (var photo in photoEntities)
        {
            listing.Photos.Add(photo);
        }

        db.Listings.Add(listing);
        await ListingVideos.ApplyAsync(db, listing.Id, current: null, video, now, cancellationToken);
        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = seller.Id,
            Action = decision.AutoApproved ? "LISTING_AUTO_APPROVED" : "LISTING_CREATED",
            Target = $"listing:{listing.Id}",
            NewValue = $"{listing.Status}|reason={decision.Reason}|price={listing.PriceEgp}|condition={listing.Condition}",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        if (decision.AutoApproved)
        {
            try
            {
                await notifier.NotifyListingApprovedAsync(seller.Id, listing.Id, listing.Title, cancellationToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogApprovedNotificationFailed(logger, ex, listing.Id);
            }
        }

        var detail = ListingMapper.ToDetailDto(
            listing,
            seller,
            deps.Category,
            deps.Governorate,
            deps.District,
            photoDtos,
            isFeatured: false,
            now);
        return Created(await ListingVideos.DescribeAsync(db, detail, cancellationToken));
    }

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "Failed to dispatch auto-approved listing notification for ListingId={ListingId}")]
    private static partial void LogApprovedNotificationFailed(ILogger logger, Exception ex, Guid listingId);
}
