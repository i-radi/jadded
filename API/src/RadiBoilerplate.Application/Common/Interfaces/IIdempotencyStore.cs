namespace RadiBoilerplate.Application.Common.Interfaces;

public sealed record StoredIdempotencyResult(
    string RequestName,
    string RequestHash,
    Guid? UserId,
    int StatusCode,
    string ResponseJson,
    bool IsPending);

public sealed record IdempotencyReservation(Guid ReservationId, StoredIdempotencyResult? Existing);

public interface IIdempotencyStore
{
    Task<IdempotencyReservation> ReserveAsync(
        string idempotencyKey,
        string requestName,
        string requestHash,
        Guid? userId,
        TimeSpan pendingLease,
        CancellationToken cancellationToken = default);

    Task CompleteAsync(
        Guid reservationId,
        int statusCode,
        string responseJson,
        TimeSpan ttl,
        CancellationToken cancellationToken = default);

    Task CompleteInTransactionAsync(
        IApplicationDBContext db,
        Guid reservationId,
        int statusCode,
        string responseJson,
        TimeSpan ttl,
        CancellationToken cancellationToken = default);

    Task ReleaseAsync(Guid reservationId, CancellationToken cancellationToken = default);
    Task<int> PurgeExpiredAsync(CancellationToken cancellationToken = default);
}
