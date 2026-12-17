namespace RadiBoilerplate.Domain.Commons;

public interface ISoftDeleteEntity
{
    public bool IsDeleted { get; set; }
    public Guid? DeletedBy { get; set; }
    public DateTime? DeletedAt { get; set; }
}

public abstract class BaseSoftDeleteAuditableEntity : IBaseAuditableEntity, ISoftDeleteEntity
{
    public virtual DateTime CreatedAt { get; set; }
    public virtual Guid? CreatedBy { get; set; }
    public virtual DateTime UpdatedAt { get; set; }
    public virtual Guid? UpdatedBy { get; set; }

    DateTime? IBaseAuditableEntity.CreatedAt
    {
        get => CreatedAt == default ? null : CreatedAt;
        set => CreatedAt = value ?? default;
    }

    DateTime? IBaseAuditableEntity.UpdatedAt
    {
        get => UpdatedAt == default ? null : UpdatedAt;
        set => UpdatedAt = value ?? default;
    }

    private bool _isDeleted;

    public virtual bool IsDeleted
    {
        get => _isDeleted || _deletedAt is not null;
        set
        {
            // Domain never reads the clock directly. Setting only the flag leaves DeletedAt empty;
            // SoftDeleteInterceptor stamps it from TimeProvider on SaveChanges.
            _isDeleted = value;
            if (!value)
            {
                _deletedAt = null;
            }
        }
    }

    public virtual Guid? DeletedBy { get; set; }

    private DateTime? _deletedAt;

    public virtual DateTime? DeletedAt
    {
        get => _deletedAt;
        set
        {
            _deletedAt = value;
            _isDeleted = value is not null;
        }
    }
}

public abstract class BaseSoftDeleteAuditableEntity<TKey> : BaseSoftDeleteAuditableEntity, IBaseEntity
    where TKey : struct
{
    public virtual TKey Id { get; set; }
}
