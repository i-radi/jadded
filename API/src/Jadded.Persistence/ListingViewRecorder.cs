using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Listings;
using Jadded.Persistence.Context;

namespace Jadded.Persistence;

public sealed class ListingViewRecorder(ApplicationDBContext db, TimeProvider timeProvider) : IListingViewRecorder
{
    private const int SaltBytes = 32;
    private static readonly TimeSpan Window = TimeSpan.FromHours(24);

    public async Task<bool> TryMarkAsync(
        Guid listingId,
        Guid? userId,
        string? ipAddress,
        string userAgent,
        CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var cutoff = now - Window;
        string hash;

        if (userId is { } id)
        {
            hash = Hash(Encoding.UTF8.GetBytes($"u:{id:N}"));
        }
        else
        {
            var today = DateOnly.FromDateTime(now);
            var visitor = Encoding.UTF8.GetBytes($"{ipAddress}\n{userAgent}");
            hash = Hash([.. await SaltAsync(today, cancellationToken), .. visitor]);

            // A 24 hour window crosses midnight, where the same visitor hashed differently.
            var yesterday = today.AddDays(-1);
            var oldSalt = await db.ViewSalts.AsNoTracking()
                .Where(s => s.Day == yesterday)
                .Select(s => s.Salt)
                .FirstOrDefaultAsync(cancellationToken);
            if (oldSalt is not null)
            {
                var oldHash = Hash([.. oldSalt, .. visitor]);
                if (await db.ListingViewMarks.AnyAsync(
                        m => m.ListingId == listingId && m.ViewerHash == oldHash && m.ViewedAt > cutoff,
                        cancellationToken))
                {
                    return false;
                }
            }
        }

        if (db.Database.IsRelational())
        {
            // One statement, so two simultaneous opens count once.
            var changed = await db.Database.ExecuteSqlInterpolatedAsync(
                $"""
                 INSERT INTO public.listing_view_marks AS m (listing_id, viewer_hash, viewed_at)
                 VALUES ({listingId}, {hash}, {now})
                 ON CONFLICT (listing_id, viewer_hash) DO UPDATE SET viewed_at = excluded.viewed_at
                 WHERE m.viewed_at <= {cutoff}
                 """,
                cancellationToken);
            return changed > 0;
        }

        var mark = await db.ListingViewMarks
            .FirstOrDefaultAsync(m => m.ListingId == listingId && m.ViewerHash == hash, cancellationToken);
        if (mark is null)
        {
            db.ListingViewMarks.Add(new ListingViewMark { ListingId = listingId, ViewerHash = hash, ViewedAt = now });
        }
        else if (mark.ViewedAt <= cutoff)
        {
            mark.ViewedAt = now;
        }
        else
        {
            return false;
        }

        await db.SaveChangesAsync(cancellationToken);
        return true;
    }

    private static string Hash(byte[] input) => Convert.ToHexStringLower(SHA256.HashData(input));

    private async Task<byte[]> SaltAsync(DateOnly day, CancellationToken cancellationToken)
    {
        var existing = await db.ViewSalts.AsNoTracking().FirstOrDefaultAsync(s => s.Day == day, cancellationToken);
        if (existing is not null)
        {
            return existing.Salt;
        }

        var salt = RandomNumberGenerator.GetBytes(SaltBytes);
        if (!db.Database.IsRelational())
        {
            db.ViewSalts.Add(new ViewSalt { Day = day, Salt = salt });
            await db.SaveChangesAsync(cancellationToken);
            return salt;
        }

        // Another instance may create the day's salt first; whichever is stored wins.
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"INSERT INTO public.view_salts (day, salt) VALUES ({day}, {salt}) ON CONFLICT (day) DO NOTHING",
            cancellationToken);
        return await db.ViewSalts.AsNoTracking().Where(s => s.Day == day).Select(s => s.Salt).FirstAsync(cancellationToken);
    }
}
