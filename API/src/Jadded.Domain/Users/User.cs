using Jadded.Domain.Commons;

namespace Jadded.Domain.Users;

public sealed class User : BaseSoftDeleteAuditableEntity<Guid>
{
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string Role { get; set; } = UserRoles.User;
    public bool IsActive { get; set; } = true;
    public string? PhoneNumber { get; set; }
    public bool IsPhoneVerified { get; set; }
    public bool IsEmailVerified { get; set; }
    public string AccountType { get; set; } = UserAccountTypes.Individual;
    public string? ShowroomName { get; set; }
    public bool IsVerifiedMerchant { get; set; }
    public DateTime? MerchantVerifiedAt { get; set; }
    public bool IsBanned { get; set; }
    public string? BanReason { get; set; }
    public DateTime? BannedAt { get; set; }
    public string? AvatarStorageKey { get; set; }
    public string? AvatarUrl { get; set; }
    public string PreferredLanguage { get; set; } = UserLanguages.Arabic;

    /// <summary>First-touch campaign data captured when the account was created; never updated afterwards.</summary>
    public string? SignupUtmSource { get; set; }
    public string? SignupUtmMedium { get; set; }
    public string? SignupUtmCampaign { get; set; }
    public string? SignupUtmContent { get; set; }
    public string? SignupReferrerHost { get; set; }
    public string? SignupLandingPath { get; set; }

    /// <summary>Admin-set active listing limit; applies only while <see cref="ListingLimitOverrideUntil"/> is in the future.</summary>
    public int? ListingLimitOverride { get; set; }
    public DateTime? ListingLimitOverrideUntil { get; set; }

    /// <summary>The terms and privacy version this user accepted, kept after account deletion as proof.</summary>
    public string? TermsAcceptedVersion { get; set; }
    public DateTime? TermsAcceptedAt { get; set; }
}

public static class UserRoles
{
    public const string Admin = "Admin";
    public const string User = "User";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Admin,
        User,
    };
}

public static class UserLanguages
{
    public const string Arabic = "ar";
    public const string English = "en";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Arabic,
        English,
    };
}

public static class UserAccountTypes
{
    public const string Individual = "Individual";
    public const string Merchant = "Merchant";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Individual,
        Merchant,
    };
}
