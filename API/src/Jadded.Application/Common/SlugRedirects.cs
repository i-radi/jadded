using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Application.Common;

public static class SlugRedirects
{
    /// <summary>A slug that is in use again no longer redirects anywhere.</summary>
    public static async Task ReleaseAsync(IApplicationDBContext db, string entityType, string slug, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(slug);

        var lowered = slug.ToLowerInvariant();
#pragma warning disable CA1304, CA1311, CA1862
        var rows = await db.SlugRedirects
            .Where(r => r.EntityType == entityType && r.OldSlug.ToLower() == lowered)
            .ToListAsync(cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862
        db.SlugRedirects.RemoveRange(rows);
    }

    /// <summary>Call when an entity's slug changes; the caller saves.</summary>
    public static async Task RecordAsync(
        IApplicationDBContext db,
        string entityType,
        Guid entityId,
        string oldSlug,
        string newSlug,
        DateTime now,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(oldSlug);
        ArgumentNullException.ThrowIfNull(newSlug);

        await ReleaseAsync(db, entityType, newSlug, cancellationToken);
        if (string.Equals(oldSlug, newSlug, StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        var lowered = oldSlug.ToLowerInvariant();
#pragma warning disable CA1304, CA1311, CA1862
        var existing = await db.SlugRedirects
            .FirstOrDefaultAsync(r => r.EntityType == entityType && r.OldSlug.ToLower() == lowered, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862
        if (existing is null)
        {
            db.SlugRedirects.Add(new SlugRedirect
            {
                EntityType = entityType,
                OldSlug = lowered,
                EntityId = entityId,
                CreatedAt = now,
            });
        }
        else
        {
            existing.EntityId = entityId;
            existing.CreatedAt = now;
        }
    }
}
