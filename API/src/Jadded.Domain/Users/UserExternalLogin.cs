using Jadded.Domain.Commons;

namespace Jadded.Domain.Users;

public sealed class UserExternalLogin : BaseSoftDeleteAuditableEntity<Guid>
{
    public Guid UserId { get; set; }
    public string Provider { get; set; } = string.Empty;
    public string ProviderSubject { get; set; } = string.Empty;
    public string? ProviderEmail { get; set; }
}

public static class ExternalAuthProviders
{
    public const string Google = "google";
    public const string Apple = "apple";
}
