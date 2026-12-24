using Jadded.Domain.Commons;

namespace Jadded.Domain.Users;

/// <summary>
/// An Expo push token of one signed-in device. Tokens are removed physically on sign-out, account
/// deletion, banning, or when the push service reports them invalid, hence <see cref="IEphemeralEntity"/>.
/// </summary>
public sealed class DevicePushToken : BaseSoftDeleteAuditableEntity<Guid>, IEphemeralEntity
{
    public Guid UserId { get; set; }
    public string Token { get; set; } = string.Empty;
    public string Platform { get; set; } = PushPlatforms.Android;
    public DateTime LastSeenAt { get; set; }
}

public static class PushPlatforms
{
    public const string Ios = "ios";
    public const string Android = "android";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Ios,
        Android,
    };
}
