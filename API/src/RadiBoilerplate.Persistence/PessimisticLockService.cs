using Microsoft.EntityFrameworkCore;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Persistence.Context;

namespace RadiBoilerplate.Persistence;

public sealed class PessimisticLockService(ApplicationDBContext db) : IPessimisticLockService
{
    public async Task AcquireAdvisoryLockAsync(string lockKey, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(lockKey);
        if (!db.Database.IsRelational())
        {
            return;
        }

        if (db.Database.CurrentTransaction is null)
        {
            throw new InvalidOperationException("Advisory locks must be acquired inside a database transaction.");
        }

        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock(hashtextextended({lockKey}, 0))",
            cancellationToken);
    }
}
