using Jadded.Domain.Commons;

namespace Jadded.Domain.Security;

/// <summary>Failed-attempt counter for one hashed subject (<c>public.auth_throttles</c>).</summary>
public sealed class AuthThrottle : IEphemeralEntity
{
    public string KeyHash { get; set; } = string.Empty;
    public string Scope { get; set; } = string.Empty;
    public int FailedCount { get; set; }
    public DateTime LastFailedAt { get; set; }
    public DateTime? BlockedUntil { get; set; }
}
