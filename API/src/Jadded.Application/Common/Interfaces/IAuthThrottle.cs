namespace Jadded.Application.Common.Interfaces;

public static class ThrottleScopes
{
    public const string Login = "login";
    public const string PasswordCheck = "password-check";
    public const string ResetRequest = "reset-request";
}

/// <summary>
/// Progressive delay after repeated failures. With a client IP the subject gets two counters: one per
/// (subject, IP) that trips at 5, and a looser one for the subject alone that trips at 20, so one address
/// cannot lock someone else out. Without a client IP there is a single counter that trips at 5.
/// </summary>
public interface IAuthThrottle
{
    /// <summary>Counts an attempt before it is verified. Returns the time to wait when it is refused.</summary>
    Task<TimeSpan?> ReserveAsync(string scope, string subject, string? clientIp, CancellationToken cancellationToken = default);

    /// <summary>Clears the subject's counters: for this address and the shared one, or all of them when <paramref name="clientIp"/> is null.</summary>
    Task ResetAsync(string scope, string subject, string? clientIp, CancellationToken cancellationToken = default);
}
