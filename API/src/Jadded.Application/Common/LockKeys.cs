using System.Security.Cryptography;
using System.Text;

namespace Jadded.Application.Common;

/// <summary>Centralized distributed lock key builders.</summary>
public static class LockKeys
{
    public static string UserEmail(string email) => $"user-email:{email.Trim().ToLowerInvariant()}";
    // Hashed so a long address cannot overflow operation_locks.operation_key.
    public static string PasswordReset(string email) =>
        $"password-reset:{Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(email.Trim().ToLowerInvariant())))}";
    public static string PasswordForgot(string email) =>
        $"password-forgot:{Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(email.Trim().ToLowerInvariant())))}";
    /// <summary>Serialises everything that rotates or revokes one user's sessions.</summary>
    public static string UserSessions(Guid userId) => $"user-sessions:{userId}";
    public static string UserBlocks(Guid blockerId) => $"user-blocks:{blockerId}";
    public static string Job(string jobName) => $"job:{jobName}";
}
