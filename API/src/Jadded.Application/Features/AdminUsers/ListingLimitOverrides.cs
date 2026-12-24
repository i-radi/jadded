using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Logging;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.AdminUsers;

internal static class ListingLimitOverrides
{
    /// <summary>Removes the user's override and audits it; the caller saves. False when there was none.</summary>
    public static bool Clear(IApplicationDBContext db, User user, Guid actorId, string? reason, DateTime now)
    {
        if (user.ListingLimitOverride is null)
        {
            return false;
        }

        var previous = SetListingLimitOverrideHandler.Describe(user);
        user.ListingLimitOverride = null;
        user.ListingLimitOverrideUntil = null;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            Action = "USER_LISTING_LIMIT_CLEARED",
            Target = $"user:{user.Id}",
            OldValue = previous,
            NewValue = "none",
            Reason = reason,
            CreatedAt = now,
            UpdatedAt = now,
        });
        return true;
    }
}
