using Microsoft.EntityFrameworkCore;
using Jadded.Domain.Categories;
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

namespace Jadded.Application.Common.Interfaces;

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
    DbSet<User> Users { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<OtpCode> OtpCodes { get; }
    DbSet<UserExternalLogin> UserExternalLogins { get; }
    DbSet<Governorate> Governorates { get; }
    DbSet<District> Districts { get; }
    DbSet<GeoWaitlistEntry> GeoWaitlist { get; }
    DbSet<Category> Categories { get; }
    DbSet<Listing> Listings { get; }
    DbSet<ListingPhoto> ListingPhotos { get; }
    DbSet<ListingReport> ListingReports { get; }
    DbSet<Jadded.Domain.Commons.SlugRedirect> SlugRedirects { get; }
    DbSet<ViewSalt> ViewSalts { get; }
    DbSet<ListingViewMark> ListingViewMarks { get; }
    DbSet<ListingVideo> ListingVideos { get; }
    DbSet<ListingFavorite> ListingFavorites { get; }
    DbSet<ListingContactReveal> ListingContactReveals { get; }
    DbSet<UserBlock> UserBlocks { get; }
    DbSet<SubscriptionPlan> SubscriptionPlans { get; }
    DbSet<UserSubscription> UserSubscriptions { get; }
    DbSet<ManualPaymentProof> ManualPaymentProofs { get; }
    DbSet<ListingBoost> ListingBoosts { get; }
    DbSet<DevicePushToken> DevicePushTokens { get; }
    DbSet<AuthThrottle> AuthThrottles { get; }
    DbSet<PendingFileDeletion> PendingFileDeletions { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
