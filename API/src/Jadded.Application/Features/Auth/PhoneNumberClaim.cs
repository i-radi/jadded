using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Auth;

/// <summary>One phone number belongs to at most one non-deleted account (index <see cref="IndexName"/>).</summary>
public static class PhoneNumberClaim
{
    public const string IndexName = "ux_users_phone_active";
    public const string Message = "This phone number is already used by another account.";
    public static readonly TimeSpan StaleHolderAge = TimeSpan.FromHours(24);

    /// <summary>
    /// True when the caller may save <paramref name="phone"/>. A holder that never verified anything and
    /// has been idle for a day loses the number, so abandoned sign-ups cannot squat it. Banned accounts
    /// keep theirs.
    /// </summary>
    public static async Task<bool> TryClaimAsync(
        IApplicationDBContext db,
        string phone,
        Guid callerId,
        DateTime now,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);

        var holders = await db.Users
            .Where(u => u.PhoneNumber == phone && u.Id != callerId)
            .ToListAsync(cancellationToken);
        if (holders.Count == 0)
        {
            return true;
        }

        var staleBefore = now - StaleHolderAge;
        if (holders.Any(h => h.IsEmailVerified
                             || h.IsPhoneVerified
                             || h.IsBanned
                             || h.UpdatedAt > staleBefore))
        {
            return false;
        }

        foreach (var holder in holders)
        {
            holder.PhoneNumber = null;
            holder.UpdatedAt = now;
        }

        // Saved on its own so the number is free before the caller's row is written.
        await db.SaveChangesAsync(cancellationToken);
        return true;
    }
}
