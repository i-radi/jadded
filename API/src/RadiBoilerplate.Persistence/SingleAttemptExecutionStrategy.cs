using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace RadiBoilerplate.Persistence;

public sealed class SingleAttemptExecutionStrategy : ExecutionStrategy
{
    public SingleAttemptExecutionStrategy(DbContext context)
        : base(context, maxRetryCount: 1, maxRetryDelay: TimeSpan.Zero)
    {
    }

    protected override bool ShouldRetryOn(Exception exception) => false;

    public static Task<T> RunAsync<T>(DbContext context, Func<Task<T>> work)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(work);
        return context.Database.IsRelational() && context.Database.CurrentTransaction is null
            ? new SingleAttemptExecutionStrategy(context).ExecuteAsync(work)
            : work();
    }
}
