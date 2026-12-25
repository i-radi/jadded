using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.AdminCategories;

public sealed record ToggleCategoryStatusRequest(
    Guid Id,
    bool IsActive) : IRequest<Response<AdminCategorySummaryDto>>, ITransactionalRequest;

public sealed class ToggleCategoryStatusRequestValidator : AbstractValidator<ToggleCategoryStatusRequest>
{
    public ToggleCategoryStatusRequestValidator()
    {
        RuleFor(x => x.Id).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class ToggleCategoryStatusHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ToggleCategoryStatusRequest, Response<AdminCategorySummaryDto>>
{
    public async Task<Response<AdminCategorySummaryDto>> Handle(
        ToggleCategoryStatusRequest request,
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

        if (!request.IsActive)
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
        var previousIsActive = category.IsActive;
        category.IsActive = request.IsActive;
        category.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "CATEGORY_STATUS_TOGGLED",
            Target = $"category:{category.Id}",
            OldValue = previousIsActive.ToString(),
            NewValue = request.IsActive.ToString(),
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        var parent = category.ParentId.HasValue
            ? await db.Categories
                .AsNoTracking()
                .Where(p => p.Id == category.ParentId.Value)
                .Select(p => new { p.NameAr, p.NameEn })
                .FirstOrDefaultAsync(cancellationToken)
            : null;

        var childCount = await db.Categories
            .CountAsync(c => c.ParentId == category.Id, cancellationToken);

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
