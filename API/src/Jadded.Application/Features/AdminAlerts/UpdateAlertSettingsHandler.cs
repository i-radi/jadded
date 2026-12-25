using System.Text.Json;
using FluentValidation;
using MediatR;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.AdminAlerts;

public sealed record UpdateAlertSettingsRequest(AlertSettingsDto Settings) : IRequest<Response<AlertSettingsDto>>;

public sealed class UpdateAlertSettingsRequestValidator : AbstractValidator<UpdateAlertSettingsRequest>
{
    public UpdateAlertSettingsRequestValidator()
    {
        RuleFor(x => x.Settings.PendingListingHours).InclusiveBetween(AlertSettings.MinHours, AlertSettings.MaxHours).WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Settings.PendingReportHours).InclusiveBetween(AlertSettings.MinHours, AlertSettings.MaxHours).WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Settings.PendingProofHours).InclusiveBetween(AlertSettings.MinHours, AlertSettings.MaxHours).WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Settings.DigestMinIntervalHours).InclusiveBetween(AlertSettings.MinHours, AlertSettings.MaxHours).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class UpdateAlertSettingsHandler(
    IApplicationDBContext db,
    IAppSettingsStore settings,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UpdateAlertSettingsRequest, Response<AlertSettingsDto>>
{
    public async Task<Response<AlertSettingsDto>> Handle(
        UpdateAlertSettingsRequest request,
        CancellationToken cancellationToken)
    {
        var next = request.Settings;

        var previous = await AlertSettings.ReadAsync(settings, cancellationToken);

        await settings.SetValueAsync(AlertSettings.DigestEnabledKey, next.DigestEnabled, cancellationToken);
        await settings.SetValueAsync(AlertSettings.PendingListingHoursKey, next.PendingListingHours, cancellationToken);
        await settings.SetValueAsync(AlertSettings.PendingReportHoursKey, next.PendingReportHours, cancellationToken);
        await settings.SetValueAsync(AlertSettings.PendingProofHoursKey, next.PendingProofHours, cancellationToken);
        await settings.SetValueAsync(AlertSettings.DigestMinIntervalHoursKey, next.DigestMinIntervalHours, cancellationToken);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "ALERT_SETTINGS_UPDATED",
            Target = "app-settings:Alerts",
            OldValue = JsonSerializer.Serialize(previous),
            NewValue = JsonSerializer.Serialize(next),
            CreatedAt = now,
            UpdatedAt = now,
        });
        await db.SaveChangesAsync(cancellationToken);

        return Success(next);
    }
}
