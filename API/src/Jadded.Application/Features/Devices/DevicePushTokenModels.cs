namespace Jadded.Application.Features.Devices;

public sealed record RegisterPushTokenBody(string? Token, string? Platform);

public sealed record RemovePushTokenBody(string? Token);
