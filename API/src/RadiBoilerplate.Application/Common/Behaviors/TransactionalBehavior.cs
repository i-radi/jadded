using MediatR;
using Microsoft.Extensions.Logging;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.Application.Common.Behaviors;

public sealed partial class TransactionalBehavior<TRequest, TResponse>(
    IApplicationDBContext db,
    IPersistenceOperations persistence,
    IPostCommitActions postCommit,
    IIdempotencyStore idempotencyStore,
    IdempotencyCompletion idempotency,
    ILogger<TransactionalBehavior<TRequest, TResponse>> logger)
    : IPipelineBehavior<TRequest, TResponse>
    where TRequest : IRequest<TResponse>
{
    public async Task<TResponse> Handle(
        TRequest request,
        RequestHandlerDelegate<TResponse> next,
        CancellationToken cancellationToken)
    {
        if (request is not ITransactionalRequest)
        {
            return await next(cancellationToken);
        }

        if (persistence.HasActiveTransaction)
        {
            return await next(cancellationToken);
        }

        var requestName = typeof(TRequest).Name;
        return await persistence.ExecuteTransactionAsync(async transaction =>
        {
            if (transaction is null)
            {
                return await RunWithPostCommitAsync(request, next, cancellationToken);
            }

            var owner = postCommit.TryBegin();
            TResponse response;
            var refused = false;
            try
            {
                response = await next(cancellationToken);
                refused = RollsBack(request, response);
                if (refused)
                {
                    await transaction.RollbackAsync(CancellationToken.None);
                }
                else
                {
                    await CompleteIdempotencyAsync(request, response, cancellationToken);
                    await transaction.CommitAsync(cancellationToken);
                }
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync(CancellationToken.None);
                LogRolledBack(logger, requestName, ex);
                if (owner)
                {
                    await postCommit.CompleteAsync(false, CancellationToken.None);
                }

                throw;
            }

            if (refused)
            {
                persistence.ClearTrackedChanges();
                LogRolledBackOnFailure(logger, requestName);
                if (owner)
                {
                    await postCommit.CompleteAsync(false, CancellationToken.None);
                }

                return response;
            }

            LogCommitted(logger, requestName);
            if (owner)
            {
                await postCommit.CompleteAsync(true, CancellationToken.None);
            }

            return response;
        }, cancellationToken);
    }

    private static bool RollsBack(TRequest request, TResponse response) =>
        request is IRollbackOnFailure && IdempotencyResponses.IsFailure(response);

    private async Task CompleteIdempotencyAsync(TRequest request, TResponse response, CancellationToken cancellationToken)
    {
        if (idempotency.For(request) is not { } reservation || !IdempotencyResponses.ShouldCache(response, out var statusCode))
        {
            return;
        }

        var json = System.Text.Json.JsonSerializer.Serialize(response, IdempotencyResponses.JsonOptions);
        await idempotencyStore.CompleteInTransactionAsync(db, reservation.ReservationId, statusCode, json, reservation.Ttl, cancellationToken);
        reservation.CompletedInTransaction = true;
    }

    private async Task<TResponse> RunWithPostCommitAsync(
        TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken cancellationToken)
    {
        var owner = postCommit.TryBegin();
        try
        {
            var response = await next(cancellationToken);
            var refused = RollsBack(request, response);
            if (refused)
            {
                persistence.ClearTrackedChanges();
            }

            if (owner)
            {
                await postCommit.CompleteAsync(!refused, CancellationToken.None);
            }

            return response;
        }
        catch
        {
            if (owner)
            {
                await postCommit.CompleteAsync(false, CancellationToken.None);
            }

            throw;
        }
    }

    [LoggerMessage(Level = LogLevel.Debug, Message = "Committed database transaction for {RequestName}")]
    private static partial void LogCommitted(ILogger logger, string requestName);

    [LoggerMessage(Level = LogLevel.Information, Message = "Rolled back database transaction for {RequestName}: the handler refused the request")]
    private static partial void LogRolledBackOnFailure(ILogger logger, string requestName);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Rolled back database transaction for {RequestName}")]
    private static partial void LogRolledBack(ILogger logger, string requestName, Exception exception);
}
