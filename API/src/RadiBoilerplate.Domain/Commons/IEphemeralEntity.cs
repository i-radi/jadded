namespace RadiBoilerplate.Domain.Commons;

/// <summary>
/// Marks a short-lived infrastructure row (locks, lock history, idempotency cache, error logs).
/// Removing one deletes it physically, and HousekeepingPurgeJob deletes old rows after retention.
/// </summary>
public interface IEphemeralEntity;
