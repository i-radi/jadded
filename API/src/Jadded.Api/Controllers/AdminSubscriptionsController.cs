using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Features.AdminSubscriptions;
using Jadded.Domain.Users;

namespace Jadded.Api.Controllers;

[Route("api/admin")]
[Authorize(Roles = UserRoles.Admin)]
public sealed class AdminSubscriptionsController : AppControllerBase
{
    [HttpGet("subscriptions/plans/export")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [Produces("text/csv")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> ExportPlans(CancellationToken ct) =>
        CsvResult(await Mediator.Send(new ExportAdminSubscriptionPlansRequest(), ct));

    /// <summary>All four plans, inactive ones included.</summary>
    [HttpGet("subscriptions/plans")]
    [ProducesResponseType<ApiResponse<IReadOnlyList<AdminSubscriptionPlanDto>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListPlans(CancellationToken ct) =>
        NewResult(await Mediator.Send(new ListAdminSubscriptionPlansRequest(), ct));

    [HttpPut("subscriptions/plans/{id:guid}")]
    [ProducesResponseType<ApiResponse<AdminSubscriptionPlanDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> UpdatePlan(Guid id, UpdateSubscriptionPlanBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(
            new UpdateSubscriptionPlanRequest(
                id,
                body.NameAr,
                body.NameEn,
                body.MaxActiveListings,
                body.ListingDurationDays,
                body.MonthlyPriceEgp,
                body.PriorityWeight,
                body.FeaturedBoostsPerMonth,
                body.IsActive),
            ct));

    [HttpGet("feature-flags")]
    [ProducesResponseType<ApiResponse<FeatureFlagsDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetFeatureFlags(CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetFeatureFlagsRequest(), ct));

    [HttpPut("feature-flags")]
    [ProducesResponseType<ApiResponse<FeatureFlagsDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> UpdateFeatureFlags(UpdateFeatureFlagsBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(
            new UpdateFeatureFlagsRequest(
                body.LaunchPromoEnabled,
                body.LaunchPromoPlanCode,
                body.LaunchPromoEndsAt,
                body.SingleBoostPriceEgp,
                body.RequireWhatsAppOtpOnFirstListing,
                body.PaidPlansEnabled,
                body.IndividualsOnlyDefault,
                body.FreeLimitIndividual,
                body.FreeLimitMerchant,
                body.FreeDurationDays,
                body.MinVersionIos,
                body.MinVersionAndroid,
                body.StoreUrlIos,
                body.StoreUrlAndroid,
                body.VideoMaxSeconds,
                body.VideoMaxMb),
            ct));
}
