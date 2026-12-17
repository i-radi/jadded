using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Persistence.Context;

namespace RadiBoilerplate.Persistence;

public sealed class EfPersistenceOperations(ApplicationDBContext db) : IPersistenceOperations
{
    public bool IsRelational => db.Database.IsRelational();

    public bool HasActiveTransaction =>
        db.Database.IsRelational() && db.Database.CurrentTransaction is not null;

    public async Task<TResult> ExecuteTransactionAsync<TResult>(
        Func<IDatabaseTransaction?, Task<TResult>> action,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(action);

        if (!db.Database.IsRelational() || db.Database.CurrentTransaction is not null)
        {
            return await action(null);
        }

        var strategy = new SingleAttemptExecutionStrategy(db);
        return await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            return await action(new EfDatabaseTransaction(transaction));
        });
    }

    public async Task<int> ExecuteDeleteOrRemoveAsync<TEntity>(
        IQueryable<TEntity> query,
        CancellationToken cancellationToken = default)
        where TEntity : class
    {
        ArgumentNullException.ThrowIfNull(query);
        if (db.Database.IsRelational())
        {
            return await query.ExecuteDeleteAsync(cancellationToken);
        }

        var list = await query.ToListAsync(cancellationToken);
        if (list.Count == 0)
        {
            return 0;
        }

        db.RemoveRange(list);
        await db.SaveChangesAsync(cancellationToken);
        return list.Count;
    }

    public void ClearTrackedChanges() => db.ChangeTracker.Clear();

    private sealed class EfDatabaseTransaction(IDbContextTransaction inner) : IDatabaseTransaction
    {
        public Task CommitAsync(CancellationToken cancellationToken = default) =>
            inner.CommitAsync(cancellationToken);

        public Task RollbackAsync(CancellationToken cancellationToken = default) =>
            inner.RollbackAsync(cancellationToken);

        public ValueTask DisposeAsync() => inner.DisposeAsync();
    }
}
