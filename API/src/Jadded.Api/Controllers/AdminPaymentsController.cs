using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminPayments;
using Jadded.Domain.Users;

namespace Jadded.Api.Controllers;

[Route("api/admin")]
[Authorize(Roles = UserRoles.Admin)]
public sealed class AdminPaymentsController : AppControllerBase
{
    [HttpGet("payments/manual/export")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [Produces("text/csv")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> ExportManual(
        [FromQuery] string? status = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default) =>
        CsvResult(await Mediator.Send(new ExportManualPaymentProofsRequest(new ListManualPaymentProofsPagedRequest(1, 1, status, search)), ct));

    /// <summary>Manual transfer proofs; those still Pending come first, oldest on top.</summary>
    [HttpGet("payments/manual")]
    [ProducesResponseType<ApiResponse<PagedResult<AdminManualPaymentProofDto>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListManual(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? status = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(new ListManualPaymentProofsPagedRequest(page, pageSize, status, search), ct));

    [HttpPost("payments/manual/{id:guid}/approve")]
    [ProducesResponseType<ApiResponse<AdminManualPaymentProofDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Approve(Guid id, ApproveManualPaymentProofBody? body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ApproveManualPaymentProofRequest(id, body?.Note), ct));

    [HttpPost("payments/manual/{id:guid}/reject")]
    [ProducesResponseType<ApiResponse<AdminManualPaymentProofDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Reject(Guid id, RejectManualPaymentProofBody? body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new RejectManualPaymentProofRequest(id, body?.Reason), ct));

    [HttpGet("settings/payments")]
    [ProducesResponseType<ApiResponse<PaymentSettingsDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSettings(CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetPaymentSettingsRequest(), ct));

    [HttpPut("settings/payments")]
    [ProducesResponseType<ApiResponse<PaymentSettingsDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> UpdateSettings(PaymentSettingsDto body, CancellationToken ct) =>
        NewResult(await Mediator.Send(
            new UpdatePaymentSettingsRequest(
                body.InstaPayAddress,
                body.InstaPayBeneficiary,
                body.VodafoneCashNumber,
                body.ManualReviewSlaTextAr,
                body.ManualReviewSlaTextEn),
            ct));
}
