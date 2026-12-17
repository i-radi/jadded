using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Jadded.Application.Common;
using Jadded.Domain.Commons;

namespace Jadded.Persistence.Interceptors;

public sealed class AuditableEntityInterceptor(TimeProvider dateTime, IActorContext actorContext) : SaveChangesInterceptor
{
    public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        UpdateEntities(eventData.Context);
        return base.SavingChanges(eventData, result);
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        UpdateEntities(eventData.Context);
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    private void UpdateEntities(DbContext? context)
    {
        if (context == null)
        {
            return;
        }

        if (context.ChangeTracker.Entries<IAppendOnlyEntity>()
            .Any(entry => entry.State is EntityState.Modified or EntityState.Deleted))
        {
            throw new InvalidOperationException("Append-only records cannot be updated or deleted.");
        }

        var userId = actorContext.ActorId();
        var now = dateTime.GetUtcNow().UtcDateTime;
        var entries = context.ChangeTracker
            .Entries<IBaseAuditableEntity>()
            .Where(entry => entry.State is EntityState.Added or EntityState.Modified);

        foreach (var entry in entries)
        {
            if (entry.State == EntityState.Added)
            {
                entry.Entity.CreatedBy ??= userId;
                if (entry.Entity.CreatedAt is null || entry.Entity.CreatedAt == default)
                {
                    entry.Entity.CreatedAt = now;
                }
            }
            else
            {
                if (entry.Metadata.FindProperty(nameof(IBaseAuditableEntity.CreatedAt)) is not null)
                {
                    entry.Property(nameof(IBaseAuditableEntity.CreatedAt)).IsModified = false;
                }

                if (entry.Metadata.FindProperty(nameof(IBaseAuditableEntity.CreatedBy)) is not null)
                {
                    entry.Property(nameof(IBaseAuditableEntity.CreatedBy)).IsModified = false;
                }
            }

            if (userId.HasValue || entry.Entity.UpdatedBy is null)
            {
                entry.Entity.UpdatedBy = userId;
                if (entry.State == EntityState.Modified
                    && entry.Metadata.FindProperty(nameof(IBaseAuditableEntity.UpdatedBy)) is not null)
                {
                    entry.Property(nameof(IBaseAuditableEntity.UpdatedBy)).IsModified = true;
                }
            }

            entry.Entity.UpdatedAt = now;
            if (entry.State == EntityState.Modified
                && entry.Metadata.FindProperty(nameof(IBaseAuditableEntity.UpdatedAt)) is not null)
            {
                entry.Property(nameof(IBaseAuditableEntity.UpdatedAt)).IsModified = true;
            }
        }
    }
}
