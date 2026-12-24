using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Devices;

public sealed record RemovePushTokenRequest(string? Token) : IRequest<Response<Unit>>;

public sealed class RemovePushTokenHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser)
    : ResponseHandler, IRequestHandler<RemovePushTokenRequest, Response<Unit>>
{
    public async Task<Response<Unit>> Handle(RemovePushTokenRequest request, CancellationToken cancellationToken)
    {
        var token = (request.Token ?? string.Empty).Trim();
        if (token.Length > 0)
        {
            var owned = await db.DevicePushTokens
                .Where(t => t.Token == token && t.UserId == currentUser.Id)
                .ToListAsync(cancellationToken);
            if (owned.Count > 0)
            {
                db.DevicePushTokens.RemoveRange(owned);
                await db.SaveChangesAsync(cancellationToken);
            }
        }

        return NoContent();
    }
}
