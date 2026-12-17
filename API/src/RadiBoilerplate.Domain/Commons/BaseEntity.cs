namespace RadiBoilerplate.Domain.Commons;

public interface IBaseEntity;

public abstract class BaseEntity<TKey> : IBaseEntity
    where TKey : struct
{
    public TKey Id { get; set; }
}
