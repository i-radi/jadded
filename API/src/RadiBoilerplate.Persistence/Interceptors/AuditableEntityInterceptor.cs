using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Persistence.Interceptors;

public sealed class AuditableEntityInterceptor(TimeProvider dateTime, IHttpContextAccessor httpContextAccessor) : SaveChangesInterceptor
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

        Guid? userId = null;
        var httpContext = httpContextAccessor.HttpContext;
        if (httpContext != null)
        {
            var currentUser = httpContext.RequestServices.GetService<ICurrentUser>();
            userId = currentUser?.UserId;
        }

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

            if (userId.HasValue || entry.Entity.UpdatedBy is null)
            {
                entry.Entity.UpdatedBy = userId;
            }

            entry.Entity.UpdatedAt = now;
        }
    }
}
