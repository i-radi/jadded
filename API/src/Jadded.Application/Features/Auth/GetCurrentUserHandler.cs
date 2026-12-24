using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Auth;

public sealed record GetCurrentUserRequest : IRequest<Response<AuthUserDto>>;

public sealed class GetCurrentUserHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser)
    : ResponseHandler, IRequestHandler<GetCurrentUserRequest, Response<AuthUserDto>>
{
    public async Task<Response<AuthUserDto>> Handle(GetCurrentUserRequest request, CancellationToken cancellationToken)
    {
        if (!currentUser.IsAuthenticated)
        {
            return Unauthorized<AuthUserDto>("Authentication required.");
        }

        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == currentUser.Id, cancellationToken);

        if (user is null)
        {
            return Unauthorized<AuthUserDto>("User session is no longer valid.");
        }

        return Success(await AuthMapper.ToDtoAsync(db, user, cancellationToken));
    }
}
