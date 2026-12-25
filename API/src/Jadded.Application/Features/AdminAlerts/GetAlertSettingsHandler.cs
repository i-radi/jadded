using MediatR;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.AdminAlerts;

public sealed record GetAlertSettingsRequest : IRequest<Response<AlertSettingsDto>>;

public sealed class GetAlertSettingsHandler(IAppSettingsStore settings)
    : ResponseHandler, IRequestHandler<GetAlertSettingsRequest, Response<AlertSettingsDto>>
{
    public async Task<Response<AlertSettingsDto>> Handle(
        GetAlertSettingsRequest request,
        CancellationToken cancellationToken) =>
        Success(await AlertSettings.ReadAsync(settings, cancellationToken));
}
