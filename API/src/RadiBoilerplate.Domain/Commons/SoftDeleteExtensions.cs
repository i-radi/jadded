namespace RadiBoilerplate.Domain.Commons;

public static class SoftDeleteExtensions
{
    /// <summary>
    /// Soft-deletes a row explicitly and records the actor. Prefer <c>Remove()</c> when EF Core's
    /// SoftDeleteInterceptor should stamp the current user automatically.
    /// </summary>
    public static void SoftDelete(this ISoftDeleteEntity entity, Guid? actorId, DateTime now)
    {
        ArgumentNullException.ThrowIfNull(entity);
        entity.IsDeleted = true;
        entity.DeletedAt = now;
        entity.DeletedBy = actorId;
    }

    public static void Restore(this ISoftDeleteEntity entity)
    {
        ArgumentNullException.ThrowIfNull(entity);
        entity.IsDeleted = false;
        entity.DeletedAt = null;
        entity.DeletedBy = null;
    }
}
