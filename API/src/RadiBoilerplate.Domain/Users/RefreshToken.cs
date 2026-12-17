using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Domain.Users;

public sealed class RefreshToken : BaseSoftDeleteAuditableEntity<Guid>
{
    public Guid UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    public string? ReplacedByTokenHash { get; set; }
}
