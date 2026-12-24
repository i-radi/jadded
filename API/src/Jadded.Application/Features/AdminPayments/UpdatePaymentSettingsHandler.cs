using MediatR;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.AdminPayments;

public sealed record UpdatePaymentSettingsRequest(
    string? InstaPayAddress,
    string? InstaPayBeneficiary,
    string? VodafoneCashNumber,
    string? ManualReviewSlaTextAr,
    string? ManualReviewSlaTextEn) : IRequest<Response<PaymentSettingsDto>>;

public sealed class UpdatePaymentSettingsHandler(
    IApplicationDBContext db,
    IAppSettingsStore settings,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UpdatePaymentSettingsRequest, Response<PaymentSettingsDto>>
{
    public const int MaxLength = 160;

    public async Task<Response<PaymentSettingsDto>> Handle(UpdatePaymentSettingsRequest request, CancellationToken cancellationToken)
    {
        var values = new (string Key, string Field, string Value)[]
        {
            (SubscriptionSettingKeys.InstaPayAddress, "instaPayAddress", Clean(request.InstaPayAddress)),
            (SubscriptionSettingKeys.InstaPayBeneficiary, "instaPayBeneficiary", Clean(request.InstaPayBeneficiary)),
            (SubscriptionSettingKeys.VodafoneCashNumber, "vodafoneCashNumber", Clean(request.VodafoneCashNumber)),
            (SubscriptionSettingKeys.ManualReviewSlaTextAr, "manualReviewSlaTextAr", Clean(request.ManualReviewSlaTextAr)),
            (SubscriptionSettingKeys.ManualReviewSlaTextEn, "manualReviewSlaTextEn", Clean(request.ManualReviewSlaTextEn)),
        };

        var tooLong = values.FirstOrDefault(v => v.Value.Length > MaxLength);
        if (tooLong.Field is not null)
        {
            return UnprocessableEntity<PaymentSettingsDto>(
                $"{tooLong.Field} must be at most {MaxLength} characters.",
                ApiErrorCodes.ValidationError);
        }

        foreach (var (key, _, value) in values)
        {
            await settings.SetValueAsync(key, value, cancellationToken);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "PAYMENT_SETTINGS_UPDATED",
            Target = "app-settings:Payment",
            NewValue = string.Join('|', values.Select(v => $"{v.Field}={v.Value}")),
            CreatedAt = now,
            UpdatedAt = now,
        });
        await db.SaveChangesAsync(cancellationToken);

        return Success(new PaymentSettingsDto(values[0].Value, values[1].Value, values[2].Value, values[3].Value, values[4].Value));
    }

    private static string Clean(string? value) => (value ?? string.Empty).Trim();
}
