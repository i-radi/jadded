using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Items;
using Jadded.Domain.Logging;
using Jadded.Domain.Pipeline;
using Jadded.Domain.Products;
using Jadded.Domain.Settings;
using Jadded.Domain.Users;
using Jadded.Domain.Workflows;

namespace Jadded.Persistence.Context;

public sealed class ApplicationDBContext(DbContextOptions<ApplicationDBContext> options)
    : DbContext(options), IApplicationDBContext
{
    public DbSet<OperationLockRecord> OperationLocks => Set<OperationLockRecord>();
    public DbSet<OperationLockHistoryRecord> OperationLockHistory => Set<OperationLockHistoryRecord>();
    public DbSet<IdempotencyRecord> IdempotencyRecords => Set<IdempotencyRecord>();
    public DbSet<AuditLogRecord> AuditLogs => Set<AuditLogRecord>();
    public DbSet<ErrorLogRecord> ErrorLogs => Set<ErrorLogRecord>();
    public DbSet<JobHealthRecord> JobHealthLogs => Set<JobHealthRecord>();
    public DbSet<WorkflowResourceRecord> WorkflowResources => Set<WorkflowResourceRecord>();
    public DbSet<AppSettingRecord> AppSettings => Set<AppSettingRecord>();
    public DbSet<SampleItem> SampleItems => Set<SampleItem>();
    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Product> Products => Set<Product>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ApplicationDBContext).Assembly);

        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            if (typeof(ISoftDeleteEntity).IsAssignableFrom(entityType.ClrType))
            {
                var parameter = System.Linq.Expressions.Expression.Parameter(entityType.ClrType, "e");
                var prop = System.Linq.Expressions.Expression.Property(parameter, nameof(ISoftDeleteEntity.IsDeleted));
                var filter = System.Linq.Expressions.Expression.Lambda(System.Linq.Expressions.Expression.Equal(prop, System.Linq.Expressions.Expression.Constant(false)), parameter);
                entityType.SetQueryFilter(filter);
            }
        }
    }
}
