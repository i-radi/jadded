using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Jadded.Domain.Categories;
using Jadded.Domain.Geo;
using Jadded.Domain.Listings;
using Jadded.Domain.Logging;
using Jadded.Domain.Pipeline;
using Jadded.Domain.Subscriptions;
using Jadded.Domain.Workflows;

namespace Jadded.Persistence.Configurations;

internal sealed class OperationLockRecordConfiguration : IEntityTypeConfiguration<OperationLockRecord>
{
    public void Configure(EntityTypeBuilder<OperationLockRecord> builder)
    {
        builder.ToTable("operation_locks", "public");
        builder.HasKey(x => x.OperationKey);
        builder.Property(x => x.OperationKey).HasColumnName("operation_key").HasMaxLength(256);
        builder.Property(x => x.OwnerInstance).HasColumnName("owner_instance").HasMaxLength(256);
        builder.Property(x => x.ExpiresAt).HasColumnName("expires_at");
    }
}

internal sealed class OperationLockHistoryRecordConfiguration : IEntityTypeConfiguration<OperationLockHistoryRecord>
{
    public void Configure(EntityTypeBuilder<OperationLockHistoryRecord> builder)
    {
        builder.ToTable("operation_lock_history", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.OperationKey).HasColumnName("operation_key").HasMaxLength(256);
        builder.Property(x => x.OwnerInstance).HasColumnName("owner_instance").HasMaxLength(256);
        builder.Property(x => x.LockCreatedAt).HasColumnName("lock_created_at");
        builder.Property(x => x.ReleasedAt).HasColumnName("released_at");
        builder.Property(x => x.DurationSeconds).HasColumnName("duration_seconds").HasPrecision(18, 4);
        builder.Property(x => x.HasExpired).HasColumnName("has_expired");
    }
}

internal sealed class IdempotencyRecordConfiguration : IEntityTypeConfiguration<IdempotencyRecord>
{
    public void Configure(EntityTypeBuilder<IdempotencyRecord> builder)
    {
        builder.ToTable("idempotency_records", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.IdempotencyKey).HasColumnName("idempotency_key").HasMaxLength(128);
        builder.Property(x => x.RequestName).HasColumnName("request_name").HasMaxLength(256);
        builder.Property(x => x.RequestHash).HasColumnName("request_hash").HasMaxLength(128);
        builder.Property(x => x.UserId).HasColumnName("user_id");
        builder.Property(x => x.Status).HasColumnName("status").HasMaxLength(32);
        builder.Property(x => x.StatusCode).HasColumnName("status_code");
        builder.Property(x => x.ResponseJson).HasColumnName("response_json").HasColumnType("jsonb");
        builder.Property(x => x.ExpiresAt).HasColumnName("expires_at");
        builder.HasIndex(x => x.IdempotencyKey).IsUnique().HasFilter("is_deleted = false");
    }
}

internal sealed class AuditLogRecordConfiguration : IEntityTypeConfiguration<AuditLogRecord>
{
    public void Configure(EntityTypeBuilder<AuditLogRecord> builder)
    {
        builder.ToTable("audit_log", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.ActorId).HasColumnName("actor_id");
        builder.Property(x => x.Action).HasColumnName("action").HasMaxLength(120);
        builder.Property(x => x.Target).HasColumnName("target").HasMaxLength(200);
        builder.Property(x => x.Details).HasColumnName("details");
        builder.Property(x => x.OldValue).HasColumnName("old_value");
        builder.Property(x => x.NewValue).HasColumnName("new_value");
        builder.Property(x => x.Reason).HasColumnName("reason");
    }
}

internal sealed class ErrorLogRecordConfiguration : IEntityTypeConfiguration<ErrorLogRecord>
{
    public void Configure(EntityTypeBuilder<ErrorLogRecord> builder)
    {
        builder.ToTable("error_logs", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.Message).HasColumnName("message");
        builder.Property(x => x.StackTrace).HasColumnName("stack_trace");
        builder.Property(x => x.ExceptionType).HasColumnName("exception_type").HasMaxLength(256);
        builder.Property(x => x.Source).HasColumnName("source").HasMaxLength(256);
        builder.Property(x => x.Path).HasColumnName("path").HasMaxLength(512);
        builder.Property(x => x.Method).HasColumnName("method").HasMaxLength(16);
        builder.Property(x => x.QueryString).HasColumnName("query_string");
        builder.Property(x => x.StatusCode).HasColumnName("status_code");
        builder.Property(x => x.UserId).HasColumnName("user_id");
        builder.Property(x => x.TraceId).HasColumnName("trace_id").HasMaxLength(128);
    }
}

internal sealed class WorkflowResourceRecordConfiguration : IEntityTypeConfiguration<WorkflowResourceRecord>
{
    public void Configure(EntityTypeBuilder<WorkflowResourceRecord> builder)
    {
        builder.ToTable("workflow_resources", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.ResourceTable).HasColumnName("resource_table").HasMaxLength(120);
        builder.Property(x => x.OwnerId).HasColumnName("owner_id");
        builder.Property(x => x.ScopeId).HasColumnName("scope_id");
        builder.Property(x => x.PayloadJson).HasColumnName("payload_json").HasColumnType("jsonb");
    }
}

internal sealed class UserConfiguration : IEntityTypeConfiguration<Jadded.Domain.Users.User>
{
    public void Configure(EntityTypeBuilder<Jadded.Domain.Users.User> builder)
    {
        builder.ToTable("users", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.FullName).HasColumnName("full_name").HasMaxLength(160);
        builder.Property(x => x.Email).HasColumnName("email").HasMaxLength(256);
        builder.Property(x => x.PasswordHash).HasColumnName("password_hash").HasMaxLength(512);
        builder.Property(x => x.Role).HasColumnName("role").HasMaxLength(64);
        builder.Property(x => x.IsActive).HasColumnName("is_active");
        builder.Property(x => x.PhoneNumber).HasColumnName("phone_number").HasMaxLength(20);
        builder.Property(x => x.IsPhoneVerified).HasColumnName("is_phone_verified");
        builder.Property(x => x.IsEmailVerified).HasColumnName("is_email_verified");
        builder.Property(x => x.AccountType).HasColumnName("account_type").HasMaxLength(32);
        builder.Property(x => x.ShowroomName).HasColumnName("showroom_name").HasMaxLength(160);
        builder.Property(x => x.IsVerifiedMerchant).HasColumnName("is_verified_merchant");
        builder.Property(x => x.MerchantVerifiedAt).HasColumnName("merchant_verified_at");
        builder.Property(x => x.IsBanned).HasColumnName("is_banned");
        builder.Property(x => x.BanReason).HasColumnName("ban_reason").HasMaxLength(500);
        builder.Property(x => x.BannedAt).HasColumnName("banned_at");
        builder.Property(x => x.AvatarStorageKey).HasColumnName("avatar_storage_key").HasMaxLength(512);
        builder.Property(x => x.AvatarUrl).HasColumnName("avatar_url").HasMaxLength(1024);
        builder.Property(x => x.PreferredLanguage).HasColumnName("preferred_language");
        builder.Property(x => x.SignupUtmSource).HasColumnName("signup_utm_source").HasMaxLength(200);
        builder.Property(x => x.SignupUtmMedium).HasColumnName("signup_utm_medium").HasMaxLength(200);
        builder.Property(x => x.SignupUtmCampaign).HasColumnName("signup_utm_campaign").HasMaxLength(200);
        builder.Property(x => x.SignupUtmContent).HasColumnName("signup_utm_content").HasMaxLength(200);
        builder.Property(x => x.SignupReferrerHost).HasColumnName("signup_referrer_host").HasMaxLength(200);
        builder.Property(x => x.SignupLandingPath).HasColumnName("signup_landing_path").HasMaxLength(300);
        builder.Property(x => x.ListingLimitOverride).HasColumnName("listing_limit_override");
        builder.Property(x => x.ListingLimitOverrideUntil).HasColumnName("listing_limit_override_until");
        builder.Property(x => x.TermsAcceptedVersion).HasColumnName("terms_accepted_version").HasMaxLength(20);
        builder.Property(x => x.TermsAcceptedAt).HasColumnName("terms_accepted_at");
        builder.HasIndex(x => x.Email).IsUnique().HasFilter("is_deleted = false");
        builder.HasIndex(x => x.PhoneNumber)
            .IsUnique()
            .HasDatabaseName("ux_users_phone_active")
            .HasFilter("is_deleted = false AND phone_number IS NOT NULL");
    }
}

internal sealed class RefreshTokenConfiguration : IEntityTypeConfiguration<Jadded.Domain.Users.RefreshToken>
{
    public void Configure(EntityTypeBuilder<Jadded.Domain.Users.RefreshToken> builder)
    {
        builder.ToTable("refresh_tokens", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.UserId).HasColumnName("user_id");
        builder.Property(x => x.TokenHash).HasColumnName("token_hash").HasMaxLength(128);
        builder.Property(x => x.ExpiresAt).HasColumnName("expires_at");
        builder.Property(x => x.RevokedAt).HasColumnName("revoked_at");
        builder.Property(x => x.ReplacedByTokenHash).HasColumnName("replaced_by_token_hash").HasMaxLength(128);
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(x => x.TokenHash).IsUnique().HasFilter("is_deleted = false");
    }
}

internal sealed class OtpCodeConfiguration : IEntityTypeConfiguration<Jadded.Domain.Users.OtpCode>
{
    public void Configure(EntityTypeBuilder<Jadded.Domain.Users.OtpCode> builder)
    {
        builder.ToTable("otp_codes", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.UserId).HasColumnName("user_id");
        builder.Property(x => x.Channel).HasColumnName("channel").HasMaxLength(32);
        builder.Property(x => x.Purpose).HasColumnName("purpose").HasMaxLength(64);
        builder.Property(x => x.Destination).HasColumnName("destination").HasMaxLength(256);
        builder.Property(x => x.CodeHash).HasColumnName("code_hash").HasMaxLength(128);
        builder.Property(x => x.ExpiresAt).HasColumnName("expires_at");
        builder.Property(x => x.AttemptCount).HasColumnName("attempt_count");
        builder.Property(x => x.MaxAttempts).HasColumnName("max_attempts");
        builder.Property(x => x.ConsumedAt).HasColumnName("consumed_at");
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class UserExternalLoginConfiguration : IEntityTypeConfiguration<Jadded.Domain.Users.UserExternalLogin>
{
    public void Configure(EntityTypeBuilder<Jadded.Domain.Users.UserExternalLogin> builder)
    {
        builder.ToTable("user_external_logins", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.UserId).HasColumnName("user_id");
        builder.Property(x => x.Provider).HasColumnName("provider").HasMaxLength(32);
        builder.Property(x => x.ProviderSubject).HasColumnName("provider_subject").HasMaxLength(256);
        builder.Property(x => x.ProviderEmail).HasColumnName("provider_email").HasMaxLength(256);
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(x => new { x.Provider, x.ProviderSubject }).IsUnique().HasFilter("is_deleted = false");
        builder.HasIndex(x => new { x.UserId, x.Provider }).IsUnique().HasFilter("is_deleted = false");
        builder.HasIndex(x => x.UserId).HasFilter("is_deleted = false");
    }
}

internal sealed class AppSettingRecordConfiguration : IEntityTypeConfiguration<Jadded.Domain.Settings.AppSettingRecord>
{
    public void Configure(EntityTypeBuilder<Jadded.Domain.Settings.AppSettingRecord> builder)
    {
        builder.ToTable("app_settings", "public");
        builder.HasKey(x => x.Key);
        builder.Property(x => x.Key).HasColumnName("key").HasMaxLength(120);
        builder.Property(x => x.ValueJson).HasColumnName("value_json").HasColumnType("jsonb");
        builder.Property(x => x.UpdatedAt).HasColumnName("updated_at");
    }
}

internal sealed class JobHealthRecordConfiguration : IEntityTypeConfiguration<Jadded.Domain.Logging.JobHealthRecord>
{
    public void Configure(EntityTypeBuilder<Jadded.Domain.Logging.JobHealthRecord> builder)
    {
        builder.ToTable("job_health_logs", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.Source).HasColumnName("source").HasMaxLength(120);
        builder.Property(x => x.IsHealthy).HasColumnName("is_healthy");
        builder.Property(x => x.Detail).HasColumnName("detail").HasMaxLength(512);
        builder.Property(x => x.RecordedAt).HasColumnName("recorded_at");
    }
}

internal sealed class GovernorateConfiguration : IEntityTypeConfiguration<Governorate>
{
    public void Configure(EntityTypeBuilder<Governorate> builder)
    {
        builder.ToTable("governorates", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.NameAr).HasColumnName("name_ar").HasMaxLength(120);
        builder.Property(x => x.NameEn).HasColumnName("name_en").HasMaxLength(120);
        builder.Property(x => x.Slug).HasColumnName("slug").HasMaxLength(120);
        builder.Property(x => x.Latitude).HasColumnName("latitude").HasPrecision(9, 6);
        builder.Property(x => x.Longitude).HasColumnName("longitude").HasPrecision(9, 6);
        builder.Property(x => x.IsActive).HasColumnName("is_active");
        builder.Property(x => x.DisplayOrder).HasColumnName("display_order");
        builder.HasMany(x => x.Districts).WithOne().HasForeignKey(x => x.GovernorateId);
        builder.HasIndex(x => x.Slug).IsUnique().HasFilter("is_deleted = false");
    }
}

internal sealed class DistrictConfiguration : IEntityTypeConfiguration<District>
{
    public void Configure(EntityTypeBuilder<District> builder)
    {
        builder.ToTable("districts", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.GovernorateId).HasColumnName("governorate_id");
        builder.Property(x => x.NameAr).HasColumnName("name_ar").HasMaxLength(120);
        builder.Property(x => x.NameEn).HasColumnName("name_en").HasMaxLength(120);
        builder.Property(x => x.Slug).HasColumnName("slug").HasMaxLength(120);
        builder.Property(x => x.Latitude).HasColumnName("latitude").HasPrecision(9, 6);
        builder.Property(x => x.Longitude).HasColumnName("longitude").HasPrecision(9, 6);
        builder.Property(x => x.IsActive).HasColumnName("is_active");
        builder.Property(x => x.DisplayOrder).HasColumnName("display_order");
        builder.HasIndex(x => new { x.GovernorateId, x.Slug }).IsUnique().HasFilter("is_deleted = false");
        builder.HasIndex(x => new { x.GovernorateId, x.IsActive }).HasFilter("is_deleted = false");
    }
}

internal sealed class GeoWaitlistEntryConfiguration : IEntityTypeConfiguration<GeoWaitlistEntry>
{
    public void Configure(EntityTypeBuilder<GeoWaitlistEntry> builder)
    {
        builder.ToTable("geo_waitlist", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.GovernorateId).HasColumnName("governorate_id");
        builder.Property(x => x.DistrictId).HasColumnName("district_id");
        builder.Property(x => x.UserId).HasColumnName("user_id");
        builder.Property(x => x.PhoneNumber).HasColumnName("phone_number").HasMaxLength(20);
        builder.Property(x => x.Email).HasColumnName("email").HasMaxLength(256);
        builder.HasOne<Governorate>().WithMany().HasForeignKey(x => x.GovernorateId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<District>().WithMany().HasForeignKey(x => x.DistrictId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(x => x.GovernorateId).HasFilter("is_deleted = false");
    }
}

internal sealed class CategoryConfiguration : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> builder)
    {
        builder.ToTable("categories", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.ParentId).HasColumnName("parent_id");
        builder.Property(x => x.NameAr).HasColumnName("name_ar").HasMaxLength(120);
        builder.Property(x => x.NameEn).HasColumnName("name_en").HasMaxLength(120);
        builder.Property(x => x.Slug).HasColumnName("slug").HasMaxLength(120);
        builder.Property(x => x.Icon).HasColumnName("icon").HasMaxLength(64);
        builder.Property(x => x.AttributeSchemaJson).HasColumnName("attribute_schema_json").HasColumnType("jsonb");
        builder.Property(x => x.MinAllowedPriceEgp).HasColumnName("min_allowed_price_egp").HasPrecision(12, 2);
        builder.Property(x => x.AutoApproveMaxPriceEgp).HasColumnName("auto_approve_max_price_egp").HasPrecision(12, 2);
        builder.Property(x => x.ForceAdminReview).HasColumnName("force_admin_review");
        builder.Property(x => x.AllowsVideo).HasColumnName("allows_video");
        builder.Property(x => x.IsActive).HasColumnName("is_active");
        builder.Property(x => x.DisplayOrder).HasColumnName("display_order");
        builder.HasOne<Category>().WithMany().HasForeignKey(x => x.ParentId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(x => x.Slug).IsUnique().HasFilter("is_deleted = false");
        builder.HasIndex(x => new { x.ParentId, x.DisplayOrder }).HasFilter("is_deleted = false");
    }
}

internal sealed class ListingConfiguration : IEntityTypeConfiguration<Listing>
{
    public void Configure(EntityTypeBuilder<Listing> builder)
    {
        builder.ToTable("listings", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.SellerId).HasColumnName("seller_id");
        builder.Property(x => x.CategoryId).HasColumnName("category_id");
        builder.Property(x => x.GovernorateId).HasColumnName("governorate_id");
        builder.Property(x => x.DistrictId).HasColumnName("district_id");
        builder.Property(x => x.Title).HasColumnName("title").HasMaxLength(120);
        builder.Property(x => x.Description).HasColumnName("description").HasMaxLength(3000);
        builder.Property(x => x.PriceEgp).HasColumnName("price_egp").HasPrecision(12, 2);
        builder.Property(x => x.IsNegotiable).HasColumnName("is_negotiable");
        builder.Property(x => x.Condition).HasColumnName("condition").HasMaxLength(32);
        builder.Property(x => x.DefectDescription).HasColumnName("defect_description").HasMaxLength(1000);
        builder.Property(x => x.HasDelivery).HasColumnName("has_delivery");
        builder.Property(x => x.IsFeatured).HasColumnName("is_featured");
        builder.Property(x => x.FeaturedUntil).HasColumnName("featured_until");
        builder.Property(x => x.ViewCount).HasColumnName("view_count");
        builder.Property(x => x.PhoneClickCount).HasColumnName("phone_click_count");
        builder.Property(x => x.WhatsAppClickCount).HasColumnName("whatsapp_click_count");
        builder.Property(x => x.AttributesJson).HasColumnName("attributes_json").HasColumnType("jsonb");
        // Status and ExpiresAt are concurrency tokens: a save based on a stale state (for example the expiry
        // job against a just-renewed listing) fails instead of overwriting it.
        builder.Property(x => x.Status).HasColumnName("status").HasMaxLength(32).IsConcurrencyToken();
        builder.Property(x => x.ModerationNote).HasColumnName("moderation_note").HasMaxLength(1000);
        builder.Property(x => x.ApprovedAt).HasColumnName("approved_at");
        builder.Property(x => x.FirstPublishedAt).HasColumnName("first_published_at");
        var searchText = builder.Property(x => x.SearchText).HasColumnName("search_text").ValueGeneratedOnAddOrUpdate();
        searchText.Metadata.SetBeforeSaveBehavior(PropertySaveBehavior.Ignore);
        searchText.Metadata.SetAfterSaveBehavior(PropertySaveBehavior.Ignore);
        builder.Property(x => x.ExpiresAt).HasColumnName("expires_at").IsConcurrencyToken();
        builder.Property(x => x.SoldAt).HasColumnName("sold_at");
        builder.Property(x => x.RejectionSource).HasColumnName("rejection_source").HasMaxLength(16);
        builder.Property(x => x.ExpiryReminderSentAt).HasColumnName("expiry_reminder_sent_at");
        builder.Property(x => x.StatusBeforeBan).HasColumnName("status_before_ban");
        builder.Property(x => x.NoteBeforeBan).HasColumnName("note_before_ban");
        builder.Property(x => x.ReviewEnteredAt).HasColumnName("review_entered_at");
        builder.Property(x => x.IdempotencyKey).HasColumnName("idempotency_key").HasMaxLength(128);
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.SellerId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Category>().WithMany().HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Governorate>().WithMany().HasForeignKey(x => x.GovernorateId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<District>().WithMany().HasForeignKey(x => x.DistrictId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(x => x.Photos).WithOne().HasForeignKey(x => x.ListingId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(x => new { x.SellerId, x.IdempotencyKey }).IsUnique().HasFilter("idempotency_key IS NOT NULL AND is_deleted = false");
        builder.HasIndex(x => new { x.SellerId, x.Status, x.CreatedAt }).HasFilter("is_deleted = false");
    }
}

internal sealed class ListingPhotoConfiguration : IEntityTypeConfiguration<ListingPhoto>
{
    public void Configure(EntityTypeBuilder<ListingPhoto> builder)
    {
        builder.ToTable("listing_photos", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.ListingId).HasColumnName("listing_id");
        builder.Property(x => x.StorageKey).HasColumnName("storage_key").HasMaxLength(512);
        builder.Property(x => x.Url).HasColumnName("url").HasMaxLength(1024);
        builder.Property(x => x.SortOrder).HasColumnName("sort_order");
        builder.Property(x => x.IsCover).HasColumnName("is_cover");
        builder.Property(x => x.ContentType).HasColumnName("content_type").HasMaxLength(64);
        builder.Property(x => x.SizeBytes).HasColumnName("size_bytes");
        builder.Property(x => x.ThumbnailStorageKey).HasColumnName("thumbnail_storage_key").HasMaxLength(512);
        builder.Property(x => x.ThumbnailUrl).HasColumnName("thumbnail_url").HasMaxLength(1024);
        builder.Property(x => x.ThumbnailSizeBytes).HasColumnName("thumbnail_size_bytes");
        builder.HasIndex(x => new { x.ListingId, x.SortOrder }).HasFilter("is_deleted = false");
    }
}

internal sealed class ListingVideoConfiguration : IEntityTypeConfiguration<ListingVideo>
{
    public void Configure(EntityTypeBuilder<ListingVideo> builder)
    {
        builder.ToTable("listing_videos", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.OwnerId).HasColumnName("owner_id");
        builder.Property(x => x.ListingId).HasColumnName("listing_id");
        builder.Property(x => x.StorageKey).HasColumnName("storage_key").HasMaxLength(512);
        builder.Property(x => x.ContentType).HasColumnName("content_type").HasMaxLength(64);
        builder.Property(x => x.SizeBytes).HasColumnName("size_bytes");
        builder.Property(x => x.DurationSeconds).HasColumnName("duration_seconds").HasPrecision(6, 2);
        builder.Property(x => x.RemovedAt).HasColumnName("removed_at");
        builder.Property(x => x.RemovedReason).HasColumnName("removed_reason").HasMaxLength(500);
        builder.HasIndex(x => x.StorageKey).IsUnique();
        builder.HasIndex(x => x.ListingId).IsUnique().HasFilter("removed_at IS NULL AND is_deleted = false");
        builder.HasIndex(x => new { x.OwnerId, x.CreatedAt });
    }
}

internal sealed class ListingReportConfiguration : IEntityTypeConfiguration<ListingReport>
{
    public void Configure(EntityTypeBuilder<ListingReport> builder)
    {
        builder.ToTable("listing_reports", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.ListingId).HasColumnName("listing_id");
        builder.Property(x => x.ReporterId).HasColumnName("reporter_id");
        builder.Property(x => x.Reason).HasColumnName("reason").HasMaxLength(32);
        builder.Property(x => x.Details).HasColumnName("details").HasMaxLength(500);
        builder.Property(x => x.Status).HasColumnName("status").HasMaxLength(32);
        builder.Property(x => x.ResolvedBy).HasColumnName("resolved_by");
        builder.Property(x => x.ResolvedAt).HasColumnName("resolved_at");
        builder.Property(x => x.ResolutionNote).HasColumnName("resolution_note").HasMaxLength(1000);
        builder.HasOne<Listing>().WithMany().HasForeignKey(x => x.ListingId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.ReporterId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.ResolvedBy).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(x => new { x.ListingId, x.ReporterId }).IsUnique().HasFilter("is_deleted = false");
        builder.HasIndex(x => new { x.Status, x.CreatedAt }).HasFilter("is_deleted = false");
        builder.HasIndex(x => new { x.ListingId, x.Status }).HasFilter("is_deleted = false");
    }
}

internal sealed class ListingContactRevealConfiguration : IEntityTypeConfiguration<ListingContactReveal>
{
    public void Configure(EntityTypeBuilder<ListingContactReveal> builder)
    {
        builder.ToTable("listing_contact_reveals", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Channel).HasMaxLength(16);
        builder.HasOne<Listing>().WithMany().HasForeignKey(x => x.ListingId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(x => x.CreatedAt);
        builder.HasIndex(x => new { x.ListingId, x.CreatedAt });
    }
}

internal sealed class SlugRedirectConfiguration : IEntityTypeConfiguration<Jadded.Domain.Commons.SlugRedirect>
{
    public void Configure(EntityTypeBuilder<Jadded.Domain.Commons.SlugRedirect> builder)
    {
        builder.ToTable("slug_redirects", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.EntityType).HasMaxLength(16);
        builder.Property(x => x.OldSlug).HasMaxLength(120);
    }
}

internal sealed class ViewSaltConfiguration : IEntityTypeConfiguration<ViewSalt>
{
    public void Configure(EntityTypeBuilder<ViewSalt> builder)
    {
        builder.ToTable("view_salts", "public");
        builder.HasKey(x => x.Day);
    }
}

internal sealed class ListingViewMarkConfiguration : IEntityTypeConfiguration<ListingViewMark>
{
    public void Configure(EntityTypeBuilder<ListingViewMark> builder)
    {
        builder.ToTable("listing_view_marks", "public");
        builder.HasKey(x => new { x.ListingId, x.ViewerHash });
        builder.Property(x => x.ViewerHash).HasMaxLength(64);
    }
}

internal sealed class UserBlockConfiguration : IEntityTypeConfiguration<Jadded.Domain.Users.UserBlock>
{
    public void Configure(EntityTypeBuilder<Jadded.Domain.Users.UserBlock> builder)
    {
        builder.ToTable("user_blocks", "public");
        builder.HasKey(x => new { x.BlockerId, x.BlockedId });
        builder.Property(x => x.BlockerId).HasColumnName("blocker_id");
        builder.Property(x => x.BlockedId).HasColumnName("blocked_id");
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.BlockerId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.BlockedId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(x => x.BlockedId);
    }
}

internal sealed class ListingFavoriteConfiguration : IEntityTypeConfiguration<ListingFavorite>
{
    public void Configure(EntityTypeBuilder<ListingFavorite> builder)
    {
        builder.ToTable("listing_favorites", "public");
        builder.HasKey(x => new { x.UserId, x.ListingId });
        builder.Property(x => x.UserId).HasColumnName("user_id");
        builder.Property(x => x.ListingId).HasColumnName("listing_id");
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Listing>().WithMany().HasForeignKey(x => x.ListingId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(x => new { x.UserId, x.CreatedAt }).IsDescending(false, true);
        builder.HasIndex(x => x.ListingId);
    }
}

internal sealed class SubscriptionPlanConfiguration : IEntityTypeConfiguration<SubscriptionPlan>
{
    public void Configure(EntityTypeBuilder<SubscriptionPlan> builder)
    {
        builder.ToTable("subscription_plans", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.Code).HasColumnName("code").HasMaxLength(32);
        builder.Property(x => x.NameAr).HasColumnName("name_ar").HasMaxLength(80);
        builder.Property(x => x.NameEn).HasColumnName("name_en").HasMaxLength(80);
        builder.Property(x => x.MaxActiveListings).HasColumnName("max_active_listings");
        builder.Property(x => x.ListingDurationDays).HasColumnName("listing_duration_days");
        builder.Property(x => x.MonthlyPriceEgp).HasColumnName("monthly_price_egp").HasPrecision(12, 2);
        builder.Property(x => x.PriorityWeight).HasColumnName("priority_weight");
        builder.Property(x => x.FeaturedBoostsPerMonth).HasColumnName("featured_boosts_per_month");
        builder.Property(x => x.IsActive).HasColumnName("is_active");
        builder.HasIndex(x => x.Code).IsUnique().HasFilter("is_deleted = false");
    }
}

internal sealed class UserSubscriptionConfiguration : IEntityTypeConfiguration<UserSubscription>
{
    public void Configure(EntityTypeBuilder<UserSubscription> builder)
    {
        builder.ToTable("user_subscriptions", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.UserId).HasColumnName("user_id");
        builder.Property(x => x.PlanId).HasColumnName("plan_id");
        builder.Property(x => x.Status).HasColumnName("status").HasMaxLength(32);
        builder.Property(x => x.StartsAt).HasColumnName("starts_at");
        builder.Property(x => x.EndsAt).HasColumnName("ends_at");
        builder.Property(x => x.PaymentMethod).HasColumnName("payment_method").HasMaxLength(32);
        builder.Property(x => x.ExternalTransactionId).HasColumnName("external_transaction_id").HasMaxLength(128);
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<SubscriptionPlan>().WithMany().HasForeignKey(x => x.PlanId).OnDelete(DeleteBehavior.Restrict);
        builder.Property(x => x.AmountEgp).HasColumnName("amount_egp").HasPrecision(12, 2);
        builder.Property(x => x.ActivatedAt).HasColumnName("activated_at");
        builder.Property(x => x.ExpiryReminderSentAt).HasColumnName("expiry_reminder_sent_at");
        builder.Property(x => x.ExpiredNotifiedAt).HasColumnName("expired_notified_at");
        builder.HasIndex(x => new { x.UserId, x.Status, x.EndsAt }).HasFilter("is_deleted = false");
        builder.HasIndex(x => x.ExternalTransactionId).IsUnique().HasFilter("external_transaction_id IS NOT NULL AND is_deleted = false");
    }
}

internal sealed class ManualPaymentProofConfiguration : IEntityTypeConfiguration<ManualPaymentProof>
{
    public void Configure(EntityTypeBuilder<ManualPaymentProof> builder)
    {
        builder.ToTable("manual_payment_proofs", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.UserId).HasColumnName("user_id");
        builder.Property(x => x.SubscriptionId).HasColumnName("subscription_id");
        builder.Property(x => x.PlanId).HasColumnName("plan_id");
        builder.Property(x => x.Method).HasColumnName("method").HasMaxLength(32);
        builder.Property(x => x.AmountEgp).HasColumnName("amount_egp").HasPrecision(12, 2);
        builder.Property(x => x.ReferenceNumber).HasColumnName("reference_number").HasMaxLength(64);
        builder.Property(x => x.ScreenshotStorageKey).HasColumnName("screenshot_storage_key").HasMaxLength(512);
        builder.Property(x => x.ScreenshotUrl).HasColumnName("screenshot_url").HasMaxLength(1024);
        builder.Property(x => x.Status).HasColumnName("status").HasMaxLength(32);
        builder.Property(x => x.AdminNote).HasColumnName("admin_note").HasMaxLength(1000);
        builder.Property(x => x.ReviewedByAdminId).HasColumnName("reviewed_by_admin_id");
        builder.Property(x => x.ReviewedAt).HasColumnName("reviewed_at");
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<UserSubscription>().WithMany().HasForeignKey(x => x.SubscriptionId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<SubscriptionPlan>().WithMany().HasForeignKey(x => x.PlanId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.ReviewedByAdminId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(x => new { x.Status, x.CreatedAt }).HasFilter("is_deleted = false");
        builder.HasIndex(x => new { x.UserId, x.Status }).HasFilter("is_deleted = false");
        builder.HasIndex(x => x.SubscriptionId).HasFilter("is_deleted = false");
    }
}

internal sealed class ListingBoostConfiguration : IEntityTypeConfiguration<ListingBoost>
{
    public void Configure(EntityTypeBuilder<ListingBoost> builder)
    {
        builder.ToTable("listing_boosts", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.ListingId).HasColumnName("listing_id");
        builder.Property(x => x.UserId).HasColumnName("user_id");
        builder.Property(x => x.SubscriptionId).HasColumnName("subscription_id");
        builder.Property(x => x.StartsAt).HasColumnName("starts_at");
        builder.Property(x => x.EndsAt).HasColumnName("ends_at");
        builder.HasOne<Listing>().WithMany().HasForeignKey(x => x.ListingId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<UserSubscription>().WithMany().HasForeignKey(x => x.SubscriptionId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(x => x.SubscriptionId).HasFilter("is_deleted = false");
        builder.HasIndex(x => new { x.ListingId, x.EndsAt }).HasFilter("is_deleted = false");
    }
}

internal sealed class DevicePushTokenConfiguration : IEntityTypeConfiguration<Jadded.Domain.Users.DevicePushToken>
{
    public void Configure(EntityTypeBuilder<Jadded.Domain.Users.DevicePushToken> builder)
    {
        builder.ToTable("device_push_tokens", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id");
        builder.Property(x => x.UserId).HasColumnName("user_id");
        builder.Property(x => x.Token).HasColumnName("token").HasMaxLength(255);
        builder.Property(x => x.Platform).HasColumnName("platform").HasMaxLength(16);
        builder.Property(x => x.LastSeenAt).HasColumnName("last_seen_at");
        builder.HasOne<Jadded.Domain.Users.User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(x => x.Token).IsUnique();
        builder.HasIndex(x => x.UserId);
    }
}

internal sealed class AuthThrottleConfiguration : IEntityTypeConfiguration<Jadded.Domain.Security.AuthThrottle>
{
    public void Configure(EntityTypeBuilder<Jadded.Domain.Security.AuthThrottle> builder)
    {
        builder.ToTable("auth_throttles", "public");
        builder.HasKey(x => x.KeyHash);
        builder.Property(x => x.KeyHash).HasColumnName("key_hash").HasMaxLength(64);
        builder.Property(x => x.Scope).HasColumnName("scope").HasMaxLength(32);
        builder.Property(x => x.FailedCount).HasColumnName("failed_count");
        builder.Property(x => x.LastFailedAt).HasColumnName("last_failed_at");
        builder.Property(x => x.BlockedUntil).HasColumnName("blocked_until");
    }
}

internal sealed class PendingFileDeletionConfiguration : IEntityTypeConfiguration<Jadded.Domain.Files.PendingFileDeletion>
{
    public void Configure(EntityTypeBuilder<Jadded.Domain.Files.PendingFileDeletion> builder)
    {
        builder.ToTable("pending_file_deletions", "public");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.StorageKey).HasColumnName("storage_key").HasMaxLength(512);
        builder.Property(x => x.LastError).HasColumnName("last_error").HasMaxLength(500);
        builder.HasIndex(x => x.StorageKey).IsUnique().HasDatabaseName("ux_pending_file_deletions_storage_key");
    }
}
