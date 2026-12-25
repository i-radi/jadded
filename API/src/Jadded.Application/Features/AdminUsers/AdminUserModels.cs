using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.AdminUsers;

public sealed record AdminUserSummaryDto(
    Guid Id,
    string FullName,
    string Email,
    string Role,
    string? PhoneNumber,
    bool IsPhoneVerified,
    bool IsEmailVerified,
    string AccountType,
    string? ShowroomName,
    bool IsVerifiedMerchant,
    DateTime? MerchantVerifiedAt,
    bool IsActive,
    bool IsBanned,
    string? BanReason,
    DateTime? BannedAt,
    DateTime CreatedAt,
    string? AvatarUrl,

    // Set only while the override is running; both are null once it has expired.
    int? ListingLimitOverride,
    DateTime? ListingLimitOverrideUntil,

    // Null means unlimited.
    int? EffectiveListingLimit,
    int UsedListingSlots,
    string? SignupUtmSource,
    string? SignupUtmMedium,
    string? SignupUtmCampaign,
    string? SignupUtmContent,
    string? SignupReferrerHost,
    string? SignupLandingPath);

public sealed record VerifyMerchantBody(bool Verified, string? Note);

public sealed record ReclassifyMerchantBody(string? ShowroomName, string Reason);

public sealed record BanUserBody(string Reason);
public sealed record DeleteUserAccountBody(string Reason);

public sealed record AdminPhoneActionBody(string Reason);

public sealed record UnbanUserBody(string? Note = null);

public sealed record SetListingLimitBody(int Limit, DateTimeOffset Until, string Reason);

public sealed record ClearListingLimitBody(string? Reason = null);

public sealed record ReclassifyIndividualBody(string Reason);

public sealed record UpdateUserRoleBody(string Role, string? Reason = null);

internal static class AdminUserMapper
{
    public static async Task<AdminUserSummaryDto> ToSummaryAsync(
        IApplicationDBContext db,
        IEffectivePlanResolver plans,
        User user,
        DateTime now,
        CancellationToken ct)
    {
        var plan = await plans.ResolveAsync(user.Id, ct);
        var used = await db.Listings.AsNoTracking().CountAsync(ListingLifecycle.OccupiesSlot(user.Id, now), ct);
        var overridden = user.ListingLimitOverrideUntil > now;

        return ToSummary(user) with
        {
            ListingLimitOverride = overridden ? user.ListingLimitOverride : null,
            ListingLimitOverrideUntil = overridden ? user.ListingLimitOverrideUntil : null,
            EffectiveListingLimit = plan.MaxActiveListings,
            UsedListingSlots = used,
        };
    }

    /// <summary>The account fields only; <see cref="ToSummaryAsync"/> adds the listing limit.</summary>
    public static AdminUserSummaryDto ToSummary(User user) =>
        new(
            user.Id,
            user.FullName,
            user.Email,
            user.Role,
            user.PhoneNumber,
            user.IsPhoneVerified,
            user.IsEmailVerified,
            user.AccountType,
            user.ShowroomName,
            user.IsVerifiedMerchant,
            user.MerchantVerifiedAt,
            user.IsActive,
            user.IsBanned,
            user.BanReason,
            user.BannedAt,
            user.CreatedAt,
            user.AvatarUrl,
            null,
            null,
            null,
            0,
            user.SignupUtmSource,
            user.SignupUtmMedium,
            user.SignupUtmCampaign,
            user.SignupUtmContent,
            user.SignupReferrerHost,
            user.SignupLandingPath);
}

internal static class AdminUserDataTableMap
{
    public static readonly DataTableFieldMap<User> Instance = new DataTableFieldMap<User>()
        .AddString("fullName", x => x.FullName, searchable: true)
        .AddString("email", x => x.Email, searchable: true)
        .AddString("phoneNumber", x => x.PhoneNumber, searchable: true)
        .AddString("role", x => x.Role)
        .AddString("accountType", x => x.AccountType)
        .AddString("showroomName", x => x.ShowroomName, searchable: true)
        .AddBool("isEmailVerified", x => x.IsEmailVerified)
        .AddBool("isVerifiedMerchant", x => x.IsVerifiedMerchant)
        .AddBool("isActive", x => x.IsActive)
        .AddBool("isBanned", x => x.IsBanned)
        .AddString("utmSource", x => x.SignupUtmSource)
        .AddString("utmCampaign", x => x.SignupUtmCampaign)
        .AddDateTime("createdAt", x => x.CreatedAt, isDefaultDesc: true);
}
