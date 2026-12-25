using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Jadded.Application.Common;
using Jadded.Domain.Commons;

namespace Jadded.Persistence.Interceptors;

public sealed class SoftDeleteInterceptor(TimeProvider dateTime, IActorContext actorContext) : SaveChangesInterceptor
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

        var nonSoftDeletableEntries = context.ChangeTracker.Entries()
            .Where(entry => entry.State is EntityState.Deleted && entry.Entity is not (ISoftDeleteEntity or IEphemeralEntity))
            .ToList();

        if (nonSoftDeletableEntries.Count > 0)
        {
            var names = string.Join(", ", nonSoftDeletableEntries.Select(e => e.Entity.GetType().Name));
            throw new InvalidOperationException($"Physical deletion is prohibited. Entity '{names}' must implement ISoftDeleteEntity.");
        }

        var entries = context.ChangeTracker
            .Entries<ISoftDeleteEntity>()
            .Where(entry => entry.State is EntityState.Deleted && entry.Entity is not IEphemeralEntity);

        foreach (var entry in entries)
        {
            entry.State = EntityState.Modified;
            entry.Entity.IsDeleted = true;
            entry.Entity.DeletedAt = now;
            entry.Entity.DeletedBy = userId;

            var softDeleteFieldNames = new HashSet<string>(StringComparer.Ordinal)
            {
                nameof(ISoftDeleteEntity.IsDeleted),
                nameof(ISoftDeleteEntity.DeletedAt),
                nameof(ISoftDeleteEntity.DeletedBy)
            };

            foreach (var property in entry.Properties)
            {
                if (!softDeleteFieldNames.Contains(property.Metadata.Name))
                {
                    property.IsModified = false;
                }
            }
        }

        foreach (var entry in context.ChangeTracker.Entries<ISoftDeleteEntity>()
                     .Where(e => e.State is EntityState.Added or EntityState.Modified && e.Entity.IsDeleted && e.Entity.DeletedAt is null)
                     .ToList())
        {
            if (entry.State == EntityState.Added || WasLive(entry))
            {
                entry.Entity.DeletedAt = now;
            }
        }

        foreach (var entry in context.ChangeTracker.Entries<ISoftDeleteEntity>())
        {
            if (!entry.Entity.IsDeleted || entry.Entity.DeletedBy is not null)
            {
                continue;
            }

            if (entry.Metadata.FindProperty(nameof(ISoftDeleteEntity.DeletedBy)) is null)
            {
                continue;
            }

            if (entry.State == EntityState.Added || (entry.State == EntityState.Modified && WasJustDeleted(entry)))
            {
                entry.Entity.DeletedBy = userId;
            }
        }
    }

    private static bool WasLive(EntityEntry<ISoftDeleteEntity> entry) =>
        entry.Metadata.FindProperty(nameof(ISoftDeleteEntity.IsDeleted)) is not null
        && entry.Property(nameof(ISoftDeleteEntity.IsDeleted)).OriginalValue is false;

    private static bool WasJustDeleted(EntityEntry<ISoftDeleteEntity> entry)
    {
        var deletedAt = entry.Metadata.FindProperty(nameof(ISoftDeleteEntity.DeletedAt));
        if (deletedAt is not null && entry.Property(nameof(ISoftDeleteEntity.DeletedAt)).IsModified)
        {
            return entry.Property(nameof(ISoftDeleteEntity.DeletedAt)).OriginalValue is null;
        }

        var isDeleted = entry.Metadata.FindProperty(nameof(ISoftDeleteEntity.IsDeleted));
        if (isDeleted is not null && entry.Property(nameof(ISoftDeleteEntity.IsDeleted)).IsModified)
        {
            return entry.Property(nameof(ISoftDeleteEntity.IsDeleted)).OriginalValue is false;
        }

        return false;
    }
}
