using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.Listings;

public sealed record UpdateListingRequest(
    Guid Id,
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
    Guid? VideoId = null,
    bool ChangesVideo = false) : IRequest<Response<ListingDetailDto>>, ITransactionalRequest;

public sealed class UpdateListingRequestValidator : AbstractValidator<UpdateListingRequest>
{
    public UpdateListingRequestValidator()
    {
        RuleFor(x => x.Id).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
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

public sealed class UpdateListingHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider,
    IFileStorage fileStorage)
    : ResponseHandler, IRequestHandler<UpdateListingRequest, Response<ListingDetailDto>>
{
    private static readonly HashSet<string> EditableStatuses = new(StringComparer.Ordinal)
    {
        ListingStatuses.PendingReview,
        ListingStatuses.NeedsRevision,
        ListingStatuses.Approved,
    };

    public async Task<Response<ListingDetailDto>> Handle(
        UpdateListingRequest request,
        CancellationToken cancellationToken)
    {
        var listing = await db.Listings
            .Include(l => l.Photos)
            .FirstOrDefaultAsync(l => l.Id == request.Id, cancellationToken);

        if (listing is null)
        {
            return NotFound<ListingDetailDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        if (listing.SellerId != currentUser.Id)
        {
            return Forbidden<ListingDetailDto>(
                "You do not have permission to edit this listing.",
                ApiErrorCodes.ListingForbidden);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        // Rejected is editable only after normal moderation (R8). An Approved listing past its expiry counts
        // as expired even before the job runs: renew first, then edit (R7).
        var editable = listing.Status == ListingStatuses.Rejected
            ? ListingLifecycle.CanResubmit(listing.Status, listing.RejectionSource)
            : EditableStatuses.Contains(listing.Status)
              && !ListingLifecycle.IsPastExpiry(listing.Status, listing.ExpiresAt, now);

        if (!editable)
        {
            return Conflict<ListingDetailDto>(
                $"Listings in '{listing.Status}' status cannot be edited.",
                ApiErrorCodes.ListingNotEditable);
        }

        var photos = request.Photos ?? [];
        var photoError = ListingMapper.ValidatePhotos<ListingDetailDto>(this, currentUser.Id, photos);
        if (photoError is not null)
        {
            return photoError;
        }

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

        var currentVideo = await ListingVideos.CurrentAsync(db, listing.Id, cancellationToken);
        var (video, videoError) = await ListingVideos.ChooseAsync<ListingDetailDto>(
            db,
            this,
            currentUser.Id,
            listing.Id,
            request.ChangesVideo ? request.VideoId : currentVideo?.Id,
            currentVideo,
            deps.Category,
            listing.CategoryId != deps.Category.Id,
            cancellationToken);
        if (videoError is not null)
        {
            return videoError;
        }

        var newVideo = video is not null && video.Id != currentVideo?.Id;

        var trimmedTitle = request.Title.Trim();
        var trimmedDescription = request.Description.Trim();
        var trimmedDefect = string.IsNullOrWhiteSpace(request.DefectDescription)
            ? null
            : request.DefectDescription.Trim();
        var normalizedAttributes = string.IsNullOrWhiteSpace(request.AttributesJson)
            ? "{}"
            : request.AttributesJson.Trim();

        var (newPhotoEntities, newPhotoDtos) = ListingMapper.BuildNormalizedPhotos(listing.Id, photos, now);
        await ListingThumbnails.AttachAsync(fileStorage, newPhotoEntities, cancellationToken);
        newPhotoDtos = ListingMapper.WithThumbnails(newPhotoDtos, newPhotoEntities);

        var seller = await db.Users.AsNoTracking().FirstAsync(u => u.Id == listing.SellerId, cancellationToken);

        var previousStatus = listing.Status;
        if (string.Equals(listing.Status, ListingStatuses.Approved, StringComparison.Ordinal))
        {
            var oldOrderedPhotos = listing.Photos
                .OrderBy(p => p.SortOrder)
                .Select(p => (p.StorageKey, p.IsCover))
                .ToList();

            var newOrderedPhotos = newPhotoEntities
                .OrderBy(p => p.SortOrder)
                .Select(p => (p.StorageKey, p.IsCover))
                .ToList();

            var photosChanged = oldOrderedPhotos.Count != newOrderedPhotos.Count
                || !oldOrderedPhotos.SequenceEqual(newOrderedPhotos);

            var hasSubstantiveChange =
                !string.Equals(listing.Title, trimmedTitle, StringComparison.Ordinal)
                || !string.Equals(listing.Description, trimmedDescription, StringComparison.Ordinal)
                || listing.CategoryId != deps.Category.Id
                || listing.DistrictId != deps.District.Id
                || !string.Equals(listing.Condition, request.Condition, StringComparison.Ordinal)
                || !string.Equals(listing.DefectDescription, trimmedDefect, StringComparison.Ordinal)
                || !string.Equals(listing.AttributesJson, normalizedAttributes, StringComparison.Ordinal)
                || photosChanged
                || request.PriceEgp > listing.PriceEgp;

            // Removing a video needs no review; adding or replacing one always does.
            if (hasSubstantiveChange || newVideo)
            {
                var isEstablishedSeller = await ListingModerationPolicy.IsEstablishedSellerAsync(
                    db,
                    seller.Id,
                    listing.Id,
                    cancellationToken);

                var decision = ListingModerationPolicy.Evaluate(
                    deps.Category,
                    request.PriceEgp,
                    seller.IsVerifiedMerchant,
                    isEstablishedSeller);

                if (!decision.AutoApproved || newVideo)
                {
                    listing.Status = ListingStatuses.PendingReview;
                    listing.ReviewEnteredAt = now;
                    listing.ApprovedAt = null;
                    listing.ExpiresAt = null;
                    listing.ModerationNote = null;
                }
            }
        }

        listing.CategoryId = deps.Category.Id;
        listing.GovernorateId = deps.Governorate.Id;
        listing.DistrictId = deps.District.Id;
        listing.Title = trimmedTitle;
        listing.Description = trimmedDescription;
        listing.PriceEgp = request.PriceEgp;
        listing.IsNegotiable = request.IsNegotiable;
        listing.Condition = request.Condition;
        listing.DefectDescription = trimmedDefect;
        listing.HasDelivery = request.HasDelivery;
        listing.AttributesJson = normalizedAttributes;
        listing.UpdatedAt = now;

        await ListingVideos.ApplyAsync(db, listing.Id, currentVideo, video, now, cancellationToken);

        foreach (var oldPhoto in listing.Photos.ToList())
        {
            oldPhoto.IsDeleted = true;
            oldPhoto.DeletedAt = now;
            oldPhoto.DeletedBy = currentUser.Id;
            oldPhoto.UpdatedAt = now;
        }

        foreach (var photo in newPhotoEntities)
        {
            db.ListingPhotos.Add(photo);
        }

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "LISTING_UPDATED",
            Target = $"listing:{listing.Id}",
            OldValue = previousStatus,
            NewValue = $"{listing.Status}|price={listing.PriceEgp}|condition={listing.Condition}{(newVideo ? $"|reason={ListingVideos.ReviewReason}" : string.Empty)}",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        var detail = ListingMapper.ToDetailDto(
            listing,
            seller,
            deps.Category,
            deps.Governorate,
            deps.District,
            newPhotoDtos,
            listing.IsFeatured && await LaunchSettings.IsPaidPlansEnabledAsync(db, cancellationToken),
            now);
        return Success(await ListingVideos.DescribeAsync(db, detail, cancellationToken));
    }
}
