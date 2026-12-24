using System.Text;

namespace Jadded.Application.Common;

public sealed class AuthOptions
{
    public const string SectionName = "Auth";

    public string Issuer { get; set; } = "Jadded";
    public string Audience { get; set; } = "Jadded.Clients";
    public string SigningKey { get; set; } = "dev-only-insecure-signing-key-change-in-production-32bytes!";
    public int AccessTokenMinutes { get; set; } = 15;
    public int RefreshTokenDays { get; set; } = 30;

    /// <summary>"Forgot password" never answers sooner than this, so timing reveals nothing.</summary>
    public double ForgotPasswordFloorSeconds { get; set; } = 2;

    public static bool IsValidSigningKey(string? signingKey) =>
        !string.IsNullOrWhiteSpace(signingKey)
        && Encoding.UTF8.GetByteCount(signingKey) >= 32
        && !signingKey.StartsWith("dev-only-insecure", StringComparison.Ordinal);
}
