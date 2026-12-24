using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Blocks;

public sealed record BlockUserBody(Guid UserId);

public sealed record BlockStatusDto(Guid UserId, bool Blocked);

public sealed record BlockedUserDto(Guid UserId, string DisplayName, string? AvatarUrl, DateTime BlockedAt);

public static class UserBlockQueries
{
    public static Task<bool> HasBlockedAsync(
        this IApplicationDBContext db, Guid blockerId, Guid blockedId, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        return db.UserBlocks.AsNoTracking()
            .AnyAsync(x => x.BlockerId == blockerId && x.BlockedId == blockedId, cancellationToken);
    }
}
