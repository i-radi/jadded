using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Devices;

public sealed record RegisterPushTokenRequest(string? Token, string? Platform) : IRequest<Response<Unit>>;

/// <summary>Upserts by token: a device that signs in as someone else moves to that user.</summary>
public sealed class RegisterPushTokenHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<RegisterPushTokenRequest, Response<Unit>>
{
    public const int MaxTokenLength = 255;

    public async Task<Response<Unit>> Handle(RegisterPushTokenRequest request, CancellationToken cancellationToken)
    {
        var token = (request.Token ?? string.Empty).Trim();
        var platform = (request.Platform ?? string.Empty).Trim().ToLowerInvariant();
        if (token.Length is 0 or > MaxTokenLength || !PushPlatforms.All.Contains(platform))
        {
            return new Response<Unit>
            {
                StatusCode = System.Net.HttpStatusCode.UnprocessableEntity,
                Succeeded = false,
                ErrorCode = ApiErrorCodes.ValidationError,
                Message = "Token is required and Platform must be ios or android.",
            };
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var existing = await db.DevicePushTokens.FirstOrDefaultAsync(t => t.Token == token, cancellationToken);
        if (existing is null)
        {
            db.DevicePushTokens.Add(new DevicePushToken
            {
                Id = Guid.NewGuid(),
                UserId = currentUser.Id,
                Token = token,
                Platform = platform,
                LastSeenAt = now,
                CreatedAt = now,
                UpdatedAt = now,
            });
        }
        else
        {
            existing.UserId = currentUser.Id;
            existing.Platform = platform;
            existing.LastSeenAt = now;
            existing.UpdatedAt = now;
        }

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            // The same device registered twice at once; the other request stored the token.
        }

        return NoContent();
    }
}
