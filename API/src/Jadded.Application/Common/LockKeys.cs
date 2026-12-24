namespace Jadded.Application.Common;

/// <summary>Centralized distributed lock key builders.</summary>
public static class LockKeys
{
    public static string UserEmail(string email) => $"user-email:{email.Trim().ToLowerInvariant()}";
    public static string Job(string jobName) => $"job:{jobName}";
}
