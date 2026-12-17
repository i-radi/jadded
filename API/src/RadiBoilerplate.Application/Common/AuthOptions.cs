using System.Text;

namespace RadiBoilerplate.Application.Common;

public sealed class AuthOptions
{
    public const string SectionName = "Auth";

    public string Issuer { get; set; } = "RadiBoilerplate";
    public string Audience { get; set; } = "RadiBoilerplate.Clients";
    public string SigningKey { get; set; } = "dev-only-insecure-signing-key-change-in-production-32bytes!";
    public int AccessTokenMinutes { get; set; } = 15;
    public int RefreshTokenDays { get; set; } = 30;

    public static bool IsValidSigningKey(string? signingKey) =>
        !string.IsNullOrWhiteSpace(signingKey)
        && Encoding.UTF8.GetByteCount(signingKey) >= 32
        && !signingKey.StartsWith("dev-only-insecure", StringComparison.Ordinal);
}
