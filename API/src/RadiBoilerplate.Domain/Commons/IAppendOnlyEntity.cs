namespace RadiBoilerplate.Domain.Commons;

/// <summary>
/// Marker interface for append-only audit/ledger entities that must never be updated or deleted once persisted.
/// </summary>
public interface IAppendOnlyEntity;
