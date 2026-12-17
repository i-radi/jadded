namespace RadiBoilerplate.Application.Common.Behaviors;

public interface IIdempotentRequest : IDistributedLockRequest
{
    public const string IdempotencyKeyHeader = "X-Idempotency-Key";
    public const string ReplayedHeader = "X-Idempotency-Replayed";

    bool IsIdempotencyKeyRequired => true;
    TimeSpan IdempotencyTtl => TimeSpan.FromHours(24);
}
