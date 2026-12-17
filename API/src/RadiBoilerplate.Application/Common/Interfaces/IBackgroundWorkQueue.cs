using System.Linq.Expressions;

namespace RadiBoilerplate.Application.Common.Interfaces;

public interface IBackgroundWorkDispatcher
{
    void Enqueue(Func<IServiceProvider, CancellationToken, Task> work);
    void EnqueueDurable<TService>(Expression<Func<TService, Task>> jobExpression) where TService : notnull;
}

public interface IHealthRecorder
{
    Task RecordAsync(string source, bool ok, string? detail, CancellationToken ct = default);
}
