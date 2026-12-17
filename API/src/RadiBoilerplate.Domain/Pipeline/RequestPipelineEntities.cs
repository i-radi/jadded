using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Domain.Pipeline;

/// <summary>
/// Cross-container distributed operation lock row stored in <c>public.operation_locks</c>.
/// </summary>
public sealed class OperationLockRecord : BaseSoftDeleteAuditableEntity, IEphemeralEntity
{
    public string OperationKey { get; set; } = string.Empty;
    public string OwnerInstance { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
}

/// <summary>
/// Audit log entry for released or expired distributed operation locks (<c>public.operation_lock_history</c>).
/// </summary>
public sealed class OperationLockHistoryRecord : BaseSoftDeleteAuditableEntity, IEphemeralEntity
{
    public Guid Id { get; set; }
    public string OperationKey { get; set; } = string.Empty;
    public string OwnerInstance { get; set; } = string.Empty;
    public DateTime LockCreatedAt { get; set; }
    public DateTime ReleasedAt { get; set; }
    public decimal DurationSeconds { get; set; }
    public bool HasExpired { get; set; }
}

/// <summary>
/// Persistent HTTP / MediatR idempotency cache record enabling safe replay and payload conflict detection.
/// </summary>
public sealed class IdempotencyRecord : BaseSoftDeleteAuditableEntity, IEphemeralEntity
{
    public Guid Id { get; set; }
    public string IdempotencyKey { get; set; } = string.Empty;
    public string RequestName { get; set; } = string.Empty;
    public string RequestHash { get; set; } = string.Empty;
    public Guid? UserId { get; set; }
    public int StatusCode { get; set; }
    public string ResponseJson { get; set; } = "{}";
    public DateTime ExpiresAt { get; set; }
    public string Status { get; set; } = IdempotencyRecordStatuses.Completed;
}

public static class IdempotencyRecordStatuses
{
    public const string Pending = "pending";
    public const string Completed = "completed";
}
