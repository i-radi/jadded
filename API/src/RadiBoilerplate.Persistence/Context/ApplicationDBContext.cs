using Microsoft.EntityFrameworkCore;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Commons;
using RadiBoilerplate.Domain.Items;
using RadiBoilerplate.Domain.Logging;
using RadiBoilerplate.Domain.Pipeline;
using RadiBoilerplate.Domain.Products;
using RadiBoilerplate.Domain.Settings;
using RadiBoilerplate.Domain.Users;
using RadiBoilerplate.Domain.Workflows;

namespace RadiBoilerplate.Persistence.Context;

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
