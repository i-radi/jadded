using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Pipeline;

namespace RadiBoilerplate.Persistence;

public sealed class IdempotencyStore(
    IServiceScopeFactory scopeFactory,
    TimeProvider clock) : IIdempotencyStore
{
    private const string EmptyJson = "{}";

    public async Task<IdempotencyReservation> ReserveAsync(
        string idempotencyKey,
        string requestName,
        string requestHash,
        Guid? userId,
        TimeSpan pendingLease,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(idempotencyKey);

        var normalizedKey = idempotencyKey.Trim();
        var nowUtc = clock.GetUtcNow().UtcDateTime;
        var leaseEndsUtc = nowUtc.Add(pendingLease > TimeSpan.Zero ? pendingLease : TimeSpan.FromMinutes(10));
        var id = Guid.NewGuid();
        var pending = IdempotencyRecordStatuses.Pending;

        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();

        if (db is DbContext efDb && efDb.Database.IsRelational())
        {
            var written = await efDb.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO public.idempotency_records
                    (id, idempotency_key, request_name, request_hash, user_id, status, status_code, response_json, expires_at, created_at, updated_at, is_deleted)
                VALUES
                    ({id}, {normalizedKey}, {requestName}, {requestHash}, {userId}, {pending}, 0, {EmptyJson}::jsonb, {leaseEndsUtc}, {nowUtc}, {nowUtc}, false)
                ON CONFLICT (idempotency_key) WHERE is_deleted = false DO UPDATE
                SET id = EXCLUDED.id,
                    request_name = EXCLUDED.request_name,
                    request_hash = EXCLUDED.request_hash,
                    user_id = EXCLUDED.user_id,
                    status = EXCLUDED.status,
                    status_code = EXCLUDED.status_code,
                    response_json = EXCLUDED.response_json,
                    expires_at = EXCLUDED.expires_at,
                    created_at = EXCLUDED.created_at,
                    updated_at = EXCLUDED.updated_at
                WHERE public.idempotency_records.expires_at <= {nowUtc}
                """, cancellationToken);

            if (written > 0)
            {
                return new IdempotencyReservation(id, null);
            }
        }
        else
        {
            var existingRow = await db.IdempotencyRecords.FirstOrDefaultAsync(r => r.IdempotencyKey == normalizedKey, cancellationToken);
            if (existingRow is null || existingRow.ExpiresAt <= nowUtc)
            {
                if (existingRow is not null)
                {
                    db.IdempotencyRecords.Remove(existingRow);
                    await db.SaveChangesAsync(cancellationToken);
                }

                db.IdempotencyRecords.Add(new IdempotencyRecord
                {
                    Id = id,
                    IdempotencyKey = normalizedKey,
                    RequestName = requestName,
                    RequestHash = requestHash,
                    UserId = userId,
                    Status = pending,
                    StatusCode = 0,
                    ResponseJson = EmptyJson,
                    ExpiresAt = leaseEndsUtc,
                    CreatedAt = nowUtc,
                    UpdatedAt = nowUtc,
                });
                await db.SaveChangesAsync(cancellationToken);
                return new IdempotencyReservation(id, null);
            }
        }

        var existing = await db.IdempotencyRecords.AsNoTracking()
            .FirstOrDefaultAsync(r => r.IdempotencyKey == normalizedKey && r.ExpiresAt > nowUtc, cancellationToken);

        return existing is null
            ? new IdempotencyReservation(id, null)
            : new IdempotencyReservation(
                existing.Id,
                new StoredIdempotencyResult(
                    existing.RequestName,
                    existing.RequestHash,
                    existing.UserId,
                    existing.StatusCode,
                    existing.ResponseJson,
                    existing.Status == IdempotencyRecordStatuses.Pending));
    }

    public async Task CompleteAsync(
        Guid reservationId,
        int statusCode,
        string responseJson,
        TimeSpan ttl,
        CancellationToken cancellationToken = default)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();
        await CompleteInTransactionAsync(db, reservationId, statusCode, responseJson, ttl, cancellationToken);
    }

    public async Task CompleteInTransactionAsync(
        IApplicationDBContext db,
        Guid reservationId,
        int statusCode,
        string responseJson,
        TimeSpan ttl,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(db);

        var nowUtc = clock.GetUtcNow().UtcDateTime;
        var expiresAt = nowUtc.Add(ttl > TimeSpan.Zero ? ttl : TimeSpan.FromHours(24));

        if (db is DbContext efDb && efDb.Database.IsRelational())
        {
            await efDb.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE public.idempotency_records
                SET status = {IdempotencyRecordStatuses.Completed},
                    status_code = {statusCode},
                    response_json = {responseJson}::jsonb,
                    expires_at = {expiresAt},
                    updated_at = {nowUtc}
                WHERE id = {reservationId}
                """, cancellationToken);
            return;
        }

        var row = await db.IdempotencyRecords.FirstOrDefaultAsync(r => r.Id == reservationId, cancellationToken);
        if (row is not null)
        {
            row.Status = IdempotencyRecordStatuses.Completed;
            row.StatusCode = statusCode;
            row.ResponseJson = responseJson;
            row.ExpiresAt = expiresAt;
            row.UpdatedAt = nowUtc;
            await db.SaveChangesAsync(cancellationToken);
        }
    }

    public async Task ReleaseAsync(Guid reservationId, CancellationToken cancellationToken = default)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();

        if (db is DbContext efDb && efDb.Database.IsRelational())
        {
            await db.IdempotencyRecords
                .Where(r => r.Id == reservationId && r.Status == IdempotencyRecordStatuses.Pending)
                .ExecuteDeleteAsync(cancellationToken);
            return;
        }

        var row = await db.IdempotencyRecords.FirstOrDefaultAsync(
            r => r.Id == reservationId && r.Status == IdempotencyRecordStatuses.Pending,
            cancellationToken);
        if (row is not null)
        {
            db.IdempotencyRecords.Remove(row);
            await db.SaveChangesAsync(cancellationToken);
        }
    }

    public async Task<int> PurgeExpiredAsync(CancellationToken cancellationToken = default)
    {
        var nowUtc = clock.GetUtcNow().UtcDateTime;
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();

        if (db is DbContext efDb && efDb.Database.IsRelational())
        {
            return await db.IdempotencyRecords
                .IgnoreQueryFilters()
                .Where(r => r.ExpiresAt <= nowUtc || r.IsDeleted)
                .ExecuteDeleteAsync(cancellationToken);
        }

        var expired = await db.IdempotencyRecords
            .IgnoreQueryFilters()
            .Where(r => r.ExpiresAt <= nowUtc || r.IsDeleted)
            .ToListAsync(cancellationToken);

        if (expired.Count == 0)
        {
            return 0;
        }

        db.IdempotencyRecords.RemoveRange(expired);
        await db.SaveChangesAsync(cancellationToken);
        return expired.Count;
    }
}
