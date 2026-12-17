namespace RadiBoilerplate.Application.Common.Interfaces;

public sealed record OperationLockHandle(string OperationKey, string OwnerInstance, bool Acquired);

public interface IOperationLockManager
{
    Task<OperationLockHandle> TryAcquireAsync(string operationKey, TimeSpan ttl, CancellationToken cancellationToken = default);
    Task ReleaseAsync(OperationLockHandle handle, CancellationToken cancellationToken = default);
    Task<int> PurgeExpiredLocksAsync(CancellationToken cancellationToken = default);
}
