using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.AdminSubscriptions;

public sealed record UpdateSubscriptionPlanRequest(
    Guid Id,
    string? NameAr,
    string? NameEn,
    int? MaxActiveListings,
    int ListingDurationDays,
    decimal MonthlyPriceEgp,
    int PriorityWeight,
    int FeaturedBoostsPerMonth,
    bool IsActive) : IRequest<Response<AdminSubscriptionPlanDto>>;

/// <summary>Plans can only be edited, never created or deleted. Changes apply to quota checks at once.</summary>
public sealed class UpdateSubscriptionPlanHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UpdateSubscriptionPlanRequest, Response<AdminSubscriptionPlanDto>>
{
    public const int MaxNameLength = 80;
    public const int MaxListingDurationDays = 365;
    public const decimal MaxPriceEgp = 1_000_000m;

    public async Task<Response<AdminSubscriptionPlanDto>> Handle(UpdateSubscriptionPlanRequest request, CancellationToken cancellationToken)
    {
        var plan = await db.SubscriptionPlans.FirstOrDefaultAsync(p => p.Id == request.Id, cancellationToken);
        if (plan is null)
        {
            return NotFound<AdminSubscriptionPlanDto>("Subscription plan not found.", ApiErrorCodes.PlanNotFound);
        }

        var nameAr = (request.NameAr ?? string.Empty).Trim();
        var nameEn = (request.NameEn ?? string.Empty).Trim();
        var problem =
            nameAr.Length is 0 or > MaxNameLength ? $"NameAr is required (at most {MaxNameLength} characters)."
            : nameEn.Length is 0 or > MaxNameLength ? $"NameEn is required (at most {MaxNameLength} characters)."
            : request.MaxActiveListings is <= 0 ? "MaxActiveListings must be greater than 0, or null for unlimited."
            : request.ListingDurationDays is < 1 or > MaxListingDurationDays ? $"ListingDurationDays must be between 1 and {MaxListingDurationDays}."
            : request.MonthlyPriceEgp is < 0 or > MaxPriceEgp ? "MonthlyPriceEgp must be 0 or more."
            : decimal.Round(request.MonthlyPriceEgp, 2) != request.MonthlyPriceEgp ? "MonthlyPriceEgp can have at most 2 decimal places."
            : request.PriorityWeight < 0 ? "PriorityWeight must be 0 or more."
            : request.FeaturedBoostsPerMonth < 0 ? "FeaturedBoostsPerMonth must be 0 or more."
            : null;
        if (problem is not null)
        {
            return UnprocessableEntity<AdminSubscriptionPlanDto>(problem, ApiErrorCodes.ValidationError);
        }

        if (string.Equals(plan.Code, SubscriptionPlanCodes.Starter, StringComparison.Ordinal)
            && (!request.IsActive || request.MonthlyPriceEgp > 0))
        {
            return UnprocessableEntity<AdminSubscriptionPlanDto>(
                "The starter plan is the free fallback for every seller: it must stay active and free.",
                ApiErrorCodes.StarterPlanProtected);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var before = Describe(plan);

        plan.NameAr = nameAr;
        plan.NameEn = nameEn;
        plan.MaxActiveListings = request.MaxActiveListings;
        plan.ListingDurationDays = request.ListingDurationDays;
        plan.MonthlyPriceEgp = request.MonthlyPriceEgp;
        plan.PriorityWeight = request.PriorityWeight;
        plan.FeaturedBoostsPerMonth = request.FeaturedBoostsPerMonth;
        plan.IsActive = request.IsActive;
        plan.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "SUBSCRIPTION_PLAN_UPDATED",
            Target = $"subscription-plan:{plan.Code}",
            OldValue = before,
            NewValue = Describe(plan),
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        return Success(ListAdminSubscriptionPlansHandler.ToDto(plan));
    }

    private static string Describe(SubscriptionPlan p) =>
        FormattableString.Invariant(
            $"max={(p.MaxActiveListings is { } max ? max.ToString(System.Globalization.CultureInfo.InvariantCulture) : "unlimited")}|days={p.ListingDurationDays}|price={p.MonthlyPriceEgp}|weight={p.PriorityWeight}|boosts={p.FeaturedBoostsPerMonth}|active={p.IsActive}");
}
