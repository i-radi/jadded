using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Api.Controllers;

[Route("api/subscriptions")]
[Authorize]
public sealed class SubscriptionsController : AppControllerBase
{
    /// <summary>Public price list with the Launch Promo state and the single-boost price.</summary>
    [HttpGet("plans")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<SubscriptionPlansResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListPlans(CancellationToken ct) =>
        NewResult(await Mediator.Send(new ListSubscriptionPlansRequest(), ct));

    /// <summary>The ways of paying that are usable right now (configured providers, manual transfer details).</summary>
    [HttpGet("payment-options")]
    [ProducesResponseType<ApiResponse<PaymentOptionsResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetPaymentOptions(CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetPaymentOptionsRequest(), ct));

    /// <summary>The caller's plan, quota, boosts, pending purchase and per-listing analytics.</summary>
    [HttpGet("me")]
    [ProducesResponseType<ApiResponse<MySubscriptionResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetMine(CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetMySubscriptionRequest(), ct));

    /// <summary>Status of one of the caller's own purchases; polled after returning from checkout.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<ApiResponse<SubscriptionStatusDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetSubscriptionRequest(id), ct));

    [HttpPost("checkout")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<SubscriptionCheckoutResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status502BadGateway)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> Checkout(SubscriptionCheckoutBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new CreateSubscriptionCheckoutRequest(body.PlanCode, body.Provider), ct));

    [HttpPost("manual-proof/screenshot")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [RequestSizeLimit(6_291_456)]
    [RequestFormLimits(MultipartBodyLengthLimit = 6_291_456)]
    [ProducesResponseType<ApiResponse<PaymentProofScreenshotResponse>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> UploadProofScreenshot(IFormFile? file, CancellationToken ct)
    {
        if (file is null)
        {
            return NewResult(await Mediator.Send(new UploadPaymentProofScreenshotRequest(null, 0), ct));
        }

        await using var stream = file.OpenReadStream();
        return NewResult(await Mediator.Send(new UploadPaymentProofScreenshotRequest(stream, file.Length), ct));
    }

    /// <summary>Serves a proof screenshot to the person who uploaded it or to an Admin.</summary>
    [HttpGet("manual-proof/screenshot/{ownerId:regex(^[[a-f0-9]]{{32}}$)}/{fileName:regex(^[[a-f0-9]]{{32}}\\.(jpg|png|webp)$)}")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetProofScreenshot(
        string ownerId,
        string fileName,
        [FromServices] IFileStorage fileStorage,
        [FromServices] ICurrentUser currentUser,
        CancellationToken ct)
    {
        if (!string.Equals(ownerId, PaymentProofStorage.OwnerFolder(currentUser.Id), StringComparison.Ordinal)
            && !string.Equals(currentUser.Role, UserRoles.Admin, StringComparison.Ordinal))
        {
            return StatusCode(StatusCodes.Status403Forbidden, ApiErrorResponse.Create(
                ApiErrorCodes.Forbidden,
                "Access denied.",
                requestId: HttpContext.TraceIdentifier));
        }

        var stream = await fileStorage.OpenReadAsync($"{PaymentProofStorage.Prefix}/{ownerId}/{fileName}", ct);
        if (stream is null)
        {
            return NotFound(ApiErrorResponse.Create(
                ApiErrorCodes.NotFound,
                "Screenshot not found.",
                requestId: HttpContext.TraceIdentifier));
        }

        Response.Headers.CacheControl = "private, no-store";
        var contentType = Path.GetExtension(fileName).ToLowerInvariant() switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "image/jpeg",
        };

        return File(stream, contentType);
    }

    [HttpPost("manual-proof")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<ManualPaymentProofResponse>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> SubmitManualProof(SubmitManualPaymentProofBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(
            new SubmitManualPaymentProofRequest(body.PlanCode, body.Method, body.ReferenceNumber, body.ScreenshotStorageKey),
            ct));
}
