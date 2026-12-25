using Jadded.Domain.Commons;

namespace Jadded.Domain.Users;

public sealed class RefreshToken : BaseSoftDeleteAuditableEntity<Guid>, IEphemeralEntity
{
    public Guid UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    public string? ReplacedByTokenHash { get; set; }
}
