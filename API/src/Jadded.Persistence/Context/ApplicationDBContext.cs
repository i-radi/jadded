using System.Linq.Expressions;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Categories;
using Jadded.Domain.Commons;
using Jadded.Domain.Files;
using Jadded.Domain.Geo;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;
using Jadded.Domain.Pipeline;
using Jadded.Domain.Security;
using Jadded.Domain.Settings;
using Jadded.Domain.Subscriptions;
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
    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<OtpCode> OtpCodes => Set<OtpCode>();
    public DbSet<UserExternalLogin> UserExternalLogins => Set<UserExternalLogin>();
    public DbSet<Governorate> Governorates => Set<Governorate>();
    public DbSet<District> Districts => Set<District>();
    public DbSet<GeoWaitlistEntry> GeoWaitlist => Set<GeoWaitlistEntry>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Listing> Listings => Set<Listing>();
    public DbSet<ListingPhoto> ListingPhotos => Set<ListingPhoto>();
    public DbSet<ListingReport> ListingReports => Set<ListingReport>();
    public DbSet<Jadded.Domain.Commons.SlugRedirect> SlugRedirects => Set<Jadded.Domain.Commons.SlugRedirect>();
    public DbSet<ViewSalt> ViewSalts => Set<ViewSalt>();
    public DbSet<ListingViewMark> ListingViewMarks => Set<ListingViewMark>();
    public DbSet<ListingVideo> ListingVideos => Set<ListingVideo>();
    public DbSet<ListingFavorite> ListingFavorites => Set<ListingFavorite>();
    public DbSet<ListingContactReveal> ListingContactReveals => Set<ListingContactReveal>();
    public DbSet<SubscriptionPlan> SubscriptionPlans => Set<SubscriptionPlan>();
    public DbSet<UserSubscription> UserSubscriptions => Set<UserSubscription>();
    public DbSet<ManualPaymentProof> ManualPaymentProofs => Set<ManualPaymentProof>();
    public DbSet<ListingBoost> ListingBoosts => Set<ListingBoost>();
    public DbSet<DevicePushToken> DevicePushTokens => Set<DevicePushToken>();
    public DbSet<UserBlock> UserBlocks => Set<UserBlock>();
    public DbSet<AuthThrottle> AuthThrottles => Set<AuthThrottle>();
    public DbSet<PendingFileDeletion> PendingFileDeletions => Set<PendingFileDeletion>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ApplicationDBContext).Assembly);
        ApplyAuditAndSnakeCaseConventions(modelBuilder);
    }

    public static void ApplyAuditAndSnakeCaseConventions(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            foreach (var property in entityType.GetProperties())
            {
                if (property is IConventionProperty conventionProperty
                    && conventionProperty.GetColumnNameConfigurationSource() == ConfigurationSource.Explicit)
                {
                    continue;
                }

                property.SetColumnName(ToSnakeCase(property.Name));
            }

            if (typeof(ISoftDeleteEntity).IsAssignableFrom(entityType.ClrType))
            {
                var parameter = Expression.Parameter(entityType.ClrType, "e");
                var prop = Expression.Property(parameter, nameof(ISoftDeleteEntity.IsDeleted));
                var filter = Expression.Lambda(Expression.Equal(prop, Expression.Constant(false)), parameter);
                entityType.SetQueryFilter(filter);
            }
        }
    }

    private static string ToSnakeCase(string name)
    {
        if (string.IsNullOrEmpty(name))
        {
            return name;
        }

        var builder = new StringBuilder(name.Length + 4);
        for (var i = 0; i < name.Length; i++)
        {
            var current = name[i];
            if (char.IsUpper(current))
            {
                if (i > 0 && (char.IsLower(name[i - 1])
                              || char.IsDigit(name[i - 1])
                              || (i + 1 < name.Length && char.IsLower(name[i + 1]))))
                {
                    builder.Append('_');
                }

                builder.Append(char.ToLowerInvariant(current));
            }
            else
            {
                builder.Append(current);
            }
        }

        return builder.ToString();
    }
}
