using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Auth;

public sealed record DeleteUserAvatarRequest : IRequest<Response<AuthUserDto>>;

public sealed class DeleteUserAvatarHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IFileStorage fileStorage,
    TimeProvider timeProvider,
    ILogger<DeleteUserAvatarHandler> logger)
    : ResponseHandler, IRequestHandler<DeleteUserAvatarRequest, Response<AuthUserDto>>
{
    public async Task<Response<AuthUserDto>> Handle(DeleteUserAvatarRequest request, CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == currentUser.Id, cancellationToken);
        if (user is null)
        {
            return NotFound<AuthUserDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        var previousKey = user.AvatarStorageKey;
        if (previousKey is null && user.AvatarUrl is null)
        {
            return Success(await AuthMapper.ToDtoAsync(db, user, cancellationToken));
        }

        user.AvatarStorageKey = null;
        user.AvatarUrl = null;
        user.UpdatedAt = timeProvider.GetUtcNow().UtcDateTime;
        await db.SaveChangesAsync(cancellationToken);

        await UserAvatarStorage.TryDeleteAsync(fileStorage, previousKey, logger);

        return Success(await AuthMapper.ToDtoAsync(db, user, cancellationToken));
    }
}
