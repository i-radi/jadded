using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Domain.Users;

public sealed class User : BaseSoftDeleteAuditableEntity<Guid>
{
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string Role { get; set; } = UserRoles.Customer;
    public bool IsActive { get; set; } = true;
}

public static class UserRoles
{
    public const string Admin = "Admin";
    public const string Customer = "Customer";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Admin,
        Customer,
    };
}
