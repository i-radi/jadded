using MediatR;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Config;

public sealed record GetPublicConfigRequest : IRequest<Response<PublicConfigDto>>;

/// <summary>Anonymous runtime configuration the clients need before sign-in (STORY-055).</summary>
public sealed class GetPublicConfigHandler(IAppSettingsStore settings)
    : ResponseHandler, IRequestHandler<GetPublicConfigRequest, Response<PublicConfigDto>>
{
    public async Task<Response<PublicConfigDto>> Handle(GetPublicConfigRequest request, CancellationToken cancellationToken) =>
        Success(await LaunchSettings.ReadAsync(settings, cancellationToken));
}
