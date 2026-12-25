using Jadded.Domain.Commons;

namespace Jadded.Domain.Users;

public sealed class OtpCode : BaseSoftDeleteAuditableEntity<Guid>, IEphemeralEntity
{
    public Guid UserId { get; set; }
    public string Channel { get; set; } = string.Empty;
    public string Purpose { get; set; } = string.Empty;
    public string Destination { get; set; } = string.Empty;
    public string CodeHash { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
    public int AttemptCount { get; set; }
    public int MaxAttempts { get; set; } = 5;
    public DateTime? ConsumedAt { get; set; }
}

public static class OtpChannels
{
    public const string Email = "email";
    public const string Whatsapp = "whatsapp";
}

public static class OtpPurposes
{
    public const string RegisterEmail = "register_email";
    public const string VerifyWhatsappPhone = "verify_whatsapp_phone";
    public const string ResetPassword = "reset_password";
}
