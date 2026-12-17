using Microsoft.EntityFrameworkCore;
using RadiBoilerplate.Domain.Items;
using RadiBoilerplate.Domain.Logging;
using RadiBoilerplate.Domain.Pipeline;
using RadiBoilerplate.Domain.Products;
using RadiBoilerplate.Domain.Settings;
using RadiBoilerplate.Domain.Users;
using RadiBoilerplate.Domain.Workflows;

namespace RadiBoilerplate.Application.Common.Interfaces;

public interface IApplicationDBContext
{
    DbSet<OperationLockRecord> OperationLocks { get; }
    DbSet<OperationLockHistoryRecord> OperationLockHistory { get; }
    DbSet<IdempotencyRecord> IdempotencyRecords { get; }
    DbSet<AuditLogRecord> AuditLogs { get; }
    DbSet<ErrorLogRecord> ErrorLogs { get; }
    DbSet<JobHealthRecord> JobHealthLogs { get; }
    DbSet<WorkflowResourceRecord> WorkflowResources { get; }
    DbSet<AppSettingRecord> AppSettings { get; }
    DbSet<SampleItem> SampleItems { get; }
    DbSet<User> Users { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<Product> Products { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
