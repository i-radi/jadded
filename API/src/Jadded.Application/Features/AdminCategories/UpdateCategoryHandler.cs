using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Categories;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.AdminCategories;

public sealed record UpdateCategoryRequest(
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
    bool? IsActive = null,
    int DisplayOrder = 100,
    bool? AllowsVideo = null) : IRequest<Response<AdminCategorySummaryDto>>, ITransactionalRequest;

public sealed class UpdateCategoryRequestValidator : AbstractValidator<UpdateCategoryRequest>
{
    public UpdateCategoryRequestValidator()
    {
        RuleFor(x => x.Id).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        CategoryValidationHelper.AddCategoryBodyRules(
            this,
            x => x.NameAr,
            x => x.NameEn,
            x => x.Slug,
            x => x.Icon,
            x => x.AttributeSchemaJson,
            x => x.MinAllowedPriceEgp,
            x => x.AutoApproveMaxPriceEgp);
    }
}

public sealed class UpdateCategoryHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UpdateCategoryRequest, Response<AdminCategorySummaryDto>>
{
    public async Task<Response<AdminCategorySummaryDto>> Handle(
        UpdateCategoryRequest request,
        CancellationToken cancellationToken)
    {
        var category = await db.Categories
            .FirstOrDefaultAsync(c => c.Id == request.Id, cancellationToken);

        if (category is null)
        {
            return NotFound<AdminCategorySummaryDto>(
                "Category not found.",
                ApiErrorCodes.CategoryNotFound);
        }

        if (request.AutoApproveMaxPriceEgp > 0 && request.AutoApproveMaxPriceEgp < request.MinAllowedPriceEgp)
        {
            return UnprocessableEntity<AdminCategorySummaryDto>(
                "AutoApproveMaxPriceEgp must be 0 or greater than or equal to MinAllowedPriceEgp.",
                ApiErrorCodes.InvalidCategoryPriceRange);
        }

        if (request.ParentId == request.Id)
        {
            return UnprocessableEntity<AdminCategorySummaryDto>(
                "A category cannot be its own parent.",
                ApiErrorCodes.CategoryDepthExceeded);
        }

        var childCount = await db.Categories
            .CountAsync(c => c.ParentId == category.Id, cancellationToken);

        Category? parent = null;
        if (request.ParentId.HasValue)
        {
            parent = await db.Categories
                .AsNoTracking()
                .FirstOrDefaultAsync(c => c.Id == request.ParentId.Value, cancellationToken);

            if (parent is null)
            {
                return NotFound<AdminCategorySummaryDto>(
                    "Parent category not found.",
                    ApiErrorCodes.CategoryNotFound);
            }

            if (parent.ParentId is not null || childCount > 0)
            {
                return UnprocessableEntity<AdminCategorySummaryDto>(
                    "Categories support at most two levels (parent and subcategory).",
                    ApiErrorCodes.CategoryDepthExceeded);
            }
        }

        var normalizedSlug = request.Slug.Trim().ToLowerInvariant();

#pragma warning disable CA1304, CA1311, CA1862
        var slugExists = await db.Categories
            .AsNoTracking()
            .AnyAsync(c => c.Id != category.Id && c.Slug.ToLower() == normalizedSlug, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (slugExists)
        {
            return Conflict<AdminCategorySummaryDto>(
                "A category with this slug already exists.",
                ApiErrorCodes.CategorySlugDuplicate);
        }

        var targetIsActive = request.IsActive ?? category.IsActive;
        if (!targetIsActive)
        {
            var hasActiveChildren = await db.Categories
                .AsNoTracking()
                .AnyAsync(c => c.ParentId == category.Id && c.IsActive, cancellationToken);

            if (hasActiveChildren)
            {
                return Conflict<AdminCategorySummaryDto>(
                    "Deactivate all active subcategories before deactivating this parent category.",
                    ApiErrorCodes.CategoryHasActiveChildren);
            }
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var oldSummary = $"min={category.MinAllowedPriceEgp}|autoMax={category.AutoApproveMaxPriceEgp}|forceReview={category.ForceAdminReview}|video={category.AllowsVideo}|active={category.IsActive}";

        await SlugRedirects.RecordAsync(db, SlugRedirect.Category, category.Id, category.Slug, normalizedSlug, now, cancellationToken);

        category.ParentId = request.ParentId;
        category.NameAr = request.NameAr.Trim();
        category.NameEn = request.NameEn.Trim();
        category.Slug = normalizedSlug;
        category.Icon = string.IsNullOrWhiteSpace(request.Icon) ? null : request.Icon.Trim();
        category.AttributeSchemaJson = string.IsNullOrWhiteSpace(request.AttributeSchemaJson)
            ? "{\"fields\":[]}"
            : request.AttributeSchemaJson.Trim();
        category.MinAllowedPriceEgp = request.MinAllowedPriceEgp;
        category.AutoApproveMaxPriceEgp = request.AutoApproveMaxPriceEgp;
        category.ForceAdminReview = request.ForceAdminReview;
        category.AllowsVideo = request.AllowsVideo ?? category.AllowsVideo;
        category.IsActive = targetIsActive;
        category.DisplayOrder = request.DisplayOrder;
        category.UpdatedAt = now;

        var newSummary = $"min={category.MinAllowedPriceEgp}|autoMax={category.AutoApproveMaxPriceEgp}|forceReview={category.ForceAdminReview}|video={category.AllowsVideo}|active={category.IsActive}";

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "CATEGORY_UPDATED",
            Target = $"category:{category.Id}",
            OldValue = oldSummary,
            NewValue = newSummary,
            CreatedAt = now,
            UpdatedAt = now,
        });

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            return Conflict<AdminCategorySummaryDto>(
                "A category with this slug already exists.",
                ApiErrorCodes.CategorySlugDuplicate);
        }

        return Success(new AdminCategorySummaryDto(
            category.Id,
            category.ParentId,
            parent?.NameAr,
            parent?.NameEn,
            category.ParentId is null,
            category.NameAr,
            category.NameEn,
            category.Slug,
            category.Icon,
            category.AttributeSchemaJson,
            category.MinAllowedPriceEgp,
            category.AutoApproveMaxPriceEgp,
            category.ForceAdminReview,
            category.IsActive,
            category.DisplayOrder,
            childCount,
            category.AllowsVideo));
    }
}
