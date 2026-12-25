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

public sealed record CreateCategoryRequest(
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

public sealed class CreateCategoryRequestValidator : AbstractValidator<CreateCategoryRequest>
{
    public CreateCategoryRequestValidator()
    {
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

public sealed class CreateCategoryHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<CreateCategoryRequest, Response<AdminCategorySummaryDto>>
{
    public async Task<Response<AdminCategorySummaryDto>> Handle(
        CreateCategoryRequest request,
        CancellationToken cancellationToken)
    {
        if (request.AutoApproveMaxPriceEgp > 0 && request.AutoApproveMaxPriceEgp < request.MinAllowedPriceEgp)
        {
            return UnprocessableEntity<AdminCategorySummaryDto>(
                "AutoApproveMaxPriceEgp must be 0 or greater than or equal to MinAllowedPriceEgp.",
                ApiErrorCodes.InvalidCategoryPriceRange);
        }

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

            if (parent.ParentId is not null)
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
            .AnyAsync(c => c.Slug.ToLower() == normalizedSlug, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (slugExists)
        {
            return Conflict<AdminCategorySummaryDto>(
                "A category with this slug already exists.",
                ApiErrorCodes.CategorySlugDuplicate);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var category = new Category
        {
            Id = Guid.NewGuid(),
            ParentId = request.ParentId,
            NameAr = request.NameAr.Trim(),
            NameEn = request.NameEn.Trim(),
            Slug = normalizedSlug,
            Icon = string.IsNullOrWhiteSpace(request.Icon) ? null : request.Icon.Trim(),
            AttributeSchemaJson = string.IsNullOrWhiteSpace(request.AttributeSchemaJson)
                ? "{\"fields\":[]}"
                : request.AttributeSchemaJson.Trim(),
            MinAllowedPriceEgp = request.MinAllowedPriceEgp,
            AutoApproveMaxPriceEgp = request.AutoApproveMaxPriceEgp,
            ForceAdminReview = request.ForceAdminReview,
            AllowsVideo = request.AllowsVideo ?? false,
            IsActive = request.IsActive ?? true,
            DisplayOrder = request.DisplayOrder,
            CreatedAt = now,
            UpdatedAt = now,
        };

        await SlugRedirects.ReleaseAsync(db, SlugRedirect.Category, category.Slug, cancellationToken);
        db.Categories.Add(category);
        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "CATEGORY_CREATED",
            Target = $"category:{category.Id}",
            NewValue = $"{category.Slug}|min={category.MinAllowedPriceEgp}|autoMax={category.AutoApproveMaxPriceEgp}|forceReview={category.ForceAdminReview}|active={category.IsActive}",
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

        return Created(new AdminCategorySummaryDto(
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
            0,
            category.AllowsVideo));
    }
}
