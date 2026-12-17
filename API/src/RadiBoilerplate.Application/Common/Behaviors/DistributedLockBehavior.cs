using MediatR;
using Microsoft.Extensions.Logging;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.Application.Common.Behaviors;

public sealed partial class DistributedLockBehavior<TRequest, TResponse>(
    IOperationLockManager lockManager,
    ICurrentUser currentUser,
    ILogger<DistributedLockBehavior<TRequest, TResponse>> logger)
    : IPipelineBehavior<TRequest, TResponse>
    where TRequest : IRequest<TResponse>
{
    public async Task<TResponse> Handle(
        TRequest request,
        RequestHandlerDelegate<TResponse> next,
        CancellationToken cancellationToken)
    {
        if (request is not IDistributedLockRequest lockRequest)
        {
            return await next(cancellationToken);
        }

        var lockKey = lockRequest.GetLockKey(currentUser);
        var handle = await lockManager.TryAcquireAsync(lockKey, lockRequest.LockDuration, cancellationToken);
        if (!handle.Acquired)
        {
            LogLockRejected(logger, typeof(TRequest).Name, handle.OperationKey);
            throw new ConflictException(lockRequest.LockContentionMessage);
        }

        try
        {
            LogLockAcquired(logger, typeof(TRequest).Name, handle.OperationKey);
            return await next(cancellationToken);
        }
        finally
        {
            await lockManager.ReleaseAsync(handle, CancellationToken.None);
            LogLockReleased(logger, typeof(TRequest).Name, handle.OperationKey);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Rejected {RequestName} due to active distributed lock {LockKey}")]
    private static partial void LogLockRejected(ILogger logger, string requestName, string lockKey);

    [LoggerMessage(Level = LogLevel.Debug, Message = "Acquired distributed lock {LockKey} for {RequestName}")]
    private static partial void LogLockAcquired(ILogger logger, string requestName, string lockKey);

    [LoggerMessage(Level = LogLevel.Debug, Message = "Released distributed lock {LockKey} for {RequestName}")]
    private static partial void LogLockReleased(ILogger logger, string requestName, string lockKey);
}
