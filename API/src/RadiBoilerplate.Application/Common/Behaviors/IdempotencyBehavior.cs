using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using MediatR;
using Microsoft.Extensions.Logging;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.Application.Common.Behaviors;

public sealed partial class IdempotencyBehavior<TRequest, TResponse>(
    IIdempotencyStore store,
    IRequestHeaderAccessor headerAccessor,
    ICurrentUser currentUser,
    IdempotencyCompletion completion,
    ILogger<IdempotencyBehavior<TRequest, TResponse>> logger)
    : IPipelineBehavior<TRequest, TResponse>
    where TRequest : IRequest<TResponse>
{
    public const string IdempotencyKeyHeader = IIdempotentRequest.IdempotencyKeyHeader;
    public const string ReplayedHeader = IIdempotentRequest.ReplayedHeader;

    private static readonly JsonSerializerOptions JsonOptions = IdempotencyResponses.JsonOptions;

    public static readonly TimeSpan PendingLease = TimeSpan.FromMinutes(10);
    public const string InProgressCode = "IDEMPOTENCY_IN_PROGRESS";
    public const int MaxIdempotencyKeyLength = 128;

    public async Task<TResponse> Handle(
        TRequest request,
        RequestHandlerDelegate<TResponse> next,
        CancellationToken cancellationToken)
    {
        if (request is not IIdempotentRequest idempotentRequest)
        {
            return await next(cancellationToken);
        }

        var rawKey = headerAccessor.GetHeader(IdempotencyKeyHeader);
        if (string.IsNullOrWhiteSpace(rawKey))
        {
            if (idempotentRequest.IsIdempotencyKeyRequired)
            {
                throw new ValidationException(
                    IdempotencyKeyHeader,
                    "The 'X-Idempotency-Key' header is required for this operation.",
                    "IDEMPOTENCY_KEY_REQUIRED");
            }

            return await next(cancellationToken);
        }

        var idempotencyKey = rawKey.Trim();
        if (idempotencyKey.Length > MaxIdempotencyKeyLength || idempotencyKey.Any(c => c < '!' || c > '~'))
        {
            throw new ValidationException(
                IdempotencyKeyHeader,
                $"The 'X-Idempotency-Key' header must be at most {MaxIdempotencyKeyLength} printable characters without spaces.");
        }

        var requestName = typeof(TRequest).FullName ?? typeof(TRequest).Name;
        var requestHash = ComputeRequestHash(request);

        var userId = currentUser.UserId;
        var reservation = await store.ReserveAsync(
            idempotencyKey, requestName, requestHash, userId, PendingLease, cancellationToken);
        if (reservation.Existing is { } existing)
        {
            if (existing.UserId != userId ||
                !string.Equals(existing.RequestName, requestName, StringComparison.Ordinal) ||
                !string.Equals(existing.RequestHash, requestHash, StringComparison.Ordinal))
            {
                LogIdempotencyConflict(logger, requestName, idempotencyKey);
                throw new ConflictException("The provided X-Idempotency-Key was already used with a different request payload.");
            }

            if (existing.IsPending)
            {
                LogIdempotencyInProgress(logger, requestName, idempotencyKey);
                throw new ConflictException($"{InProgressCode}: a request with this X-Idempotency-Key is still being processed. Retry shortly.");
            }

            var cached = JsonSerializer.Deserialize<TResponse>(existing.ResponseJson, JsonOptions)
                         ?? throw new ConflictException("The stored response for this X-Idempotency-Key cannot be replayed. Use a new key.");
            headerAccessor.SetResponseHeader(ReplayedHeader, "true");
            LogIdempotencyReplay(logger, requestName, idempotencyKey);
            return cached;
        }

        completion.Begin(request, reservation.ReservationId, idempotentRequest.IdempotencyTtl);
        TResponse response;
        bool completedInTransaction;
        try
        {
            response = await next(cancellationToken);
            completedInTransaction = completion.For(request)?.CompletedInTransaction == true;
        }
        catch
        {
            await store.ReleaseAsync(reservation.ReservationId, CancellationToken.None);
            throw;
        }
        finally
        {
            completion.End(request);
        }

        if (completedInTransaction)
        {
            LogIdempotencySaved(logger, requestName, idempotencyKey, 0);
            return response;
        }

        if (IdempotencyResponses.ShouldCache(response, out var statusCode))
        {
            var responseJson = JsonSerializer.Serialize(response, JsonOptions);
            await store.CompleteAsync(reservation.ReservationId, statusCode, responseJson, idempotentRequest.IdempotencyTtl, cancellationToken);
            LogIdempotencySaved(logger, requestName, idempotencyKey, statusCode);
        }
        else
        {
            await store.ReleaseAsync(reservation.ReservationId, CancellationToken.None);
        }

        return response;
    }

    internal static string ComputeRequestHash(TRequest request)
    {
        var json = JsonSerializer.Serialize(request, JsonOptions);
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(json));
        return Convert.ToHexStringLower(hash);
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Idempotency key conflict on {RequestName} for key {IdempotencyKey}")]
    private static partial void LogIdempotencyConflict(ILogger logger, string requestName, string idempotencyKey);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Idempotency key {IdempotencyKey} for {RequestName} is still being processed")]
    private static partial void LogIdempotencyInProgress(ILogger logger, string requestName, string idempotencyKey);

    [LoggerMessage(Level = LogLevel.Information, Message = "Replaying cached idempotent response for {RequestName} key {IdempotencyKey}")]
    private static partial void LogIdempotencyReplay(ILogger logger, string requestName, string idempotencyKey);

    [LoggerMessage(Level = LogLevel.Debug, Message = "Cached idempotent response for {RequestName} key {IdempotencyKey} status {StatusCode}")]
    private static partial void LogIdempotencySaved(ILogger logger, string requestName, string idempotencyKey, int statusCode);
}
