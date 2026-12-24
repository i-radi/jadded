using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Users;

namespace Jadded.Application.Common;

/// <summary>
/// Which language a message uses. Messages caused by someone else or by the system use the
/// recipient's stored language, never the <c>Accept-Language</c> of whoever triggered them.
/// </summary>
public static class UserLanguageLookup
{
    /// <summary>The language of a request: <c>en*</c> is English, everything else is Arabic.</summary>
    public static string FromAcceptLanguage(string? acceptLanguage) =>
        acceptLanguage?.Trim().StartsWith(UserLanguages.English, StringComparison.OrdinalIgnoreCase) == true
            ? UserLanguages.English
            : UserLanguages.Arabic;

    /// <summary>The stored language of a user; Arabic when the user cannot be found.</summary>
    public static async Task<string> PreferredLanguageOfAsync(
        this IApplicationDBContext db,
        Guid userId,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);

        var language = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => u.PreferredLanguage)
            .FirstOrDefaultAsync(cancellationToken);

        return language ?? UserLanguages.Arabic;
    }
}
