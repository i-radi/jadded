using Jadded.Application.Common;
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
    string? AvatarUrl);

public sealed record VerifyMerchantBody(bool Verified, string? Note);

public sealed record ReclassifyMerchantBody(string? ShowroomName, string Reason);

public sealed record BanUserBody(string Reason);

public sealed record UnbanUserBody(string? Note = null);

public sealed record UpdateUserRoleBody(string Role, string? Reason = null);

internal static class AdminUserMapper
{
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
            user.AvatarUrl);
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
        .AddDateTime("createdAt", x => x.CreatedAt, isDefaultDesc: true);
}
