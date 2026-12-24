namespace Jadded.Application.Features.AdminPayments;

public sealed record AdminManualPaymentProofDto(
    Guid Id,
    Guid UserId,
    string UserName,
    string UserEmail,
    string? UserPhone,
    string PlanCode,
    string PlanNameAr,
    string PlanNameEn,
    string Method,
    decimal AmountEgp,
    string ReferenceNumber,
    string ScreenshotUrl,
    string Status,
    string? AdminNote,
    DateTime? ReviewedAt,
    DateTime CreatedAt);

public sealed record ApproveManualPaymentProofBody(string? Note = null);

public sealed record RejectManualPaymentProofBody(string? Reason = null);

public sealed record PaymentSettingsDto(
    string? InstaPayAddress,
    string? InstaPayBeneficiary,
    string? VodafoneCashNumber,
    string? ManualReviewSlaTextAr,
    string? ManualReviewSlaTextEn);
