using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Notifications;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public sealed class EmailOtpService(
    IApplicationDBContext db,
    IEmailSender emailSender,
    IRequestHeaderAccessor headerAccessor,
    TimeProvider timeProvider)
{
    public const int ExpiresInSeconds = 600;
    public const int CooldownSeconds = 60;
    public const int MaxAttempts = 5;
    public const int MaxSendsPerHour = 5;

    private static readonly TimeSpan OtpTtl = TimeSpan.FromSeconds(ExpiresInSeconds);
    private static readonly TimeSpan CooldownWindow = TimeSpan.FromSeconds(CooldownSeconds);
    private static readonly TimeSpan RollingWindow = TimeSpan.FromHours(1);

    public async Task<TimeSpan?> GetRateLimitRetryAfterAsync(Guid userId, string purpose, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var windowStart = now.Subtract(RollingWindow);

        var recentCreatedAt = await db.OtpCodes
            .AsNoTracking()
            .Where(x => x.UserId == userId
                        && x.Channel == OtpChannels.Email
                        && x.Purpose == purpose
                        && x.CreatedAt >= windowStart)
            .OrderByDescending(x => x.CreatedAt)
            .Select(x => x.CreatedAt)
            .ToListAsync(cancellationToken);

        if (recentCreatedAt.Count == 0)
        {
            return null;
        }

        var sinceLast = now - recentCreatedAt[0];
        if (sinceLast < CooldownWindow)
        {
            var remaining = CooldownWindow - sinceLast;
            return remaining > TimeSpan.FromSeconds(1) ? remaining : TimeSpan.FromSeconds(1);
        }

        if (recentCreatedAt.Count >= MaxSendsPerHour)
        {
            var oldestInWindow = recentCreatedAt[MaxSendsPerHour - 1];
            var resetAt = oldestInWindow.Add(RollingWindow);
            var remaining = resetAt - now;
            return remaining > TimeSpan.FromSeconds(1) ? remaining : TimeSpan.FromSeconds(1);
        }

        return null;
    }

    public async Task<string> PrepareOtpAsync(User user, string purpose, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var priorActive = await db.OtpCodes
            .Where(x => x.UserId == user.Id
                        && x.Channel == OtpChannels.Email
                        && x.Purpose == purpose
                        && x.ConsumedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var prior in priorActive)
        {
            prior.ConsumedAt = now;
            prior.UpdatedAt = now;
        }

        var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6", CultureInfo.InvariantCulture);

        db.OtpCodes.Add(new OtpCode
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            Channel = OtpChannels.Email,
            Purpose = purpose,
            Destination = user.Email,
            CodeHash = ComputeHash(user.Id, purpose, code),
            ExpiresAt = now.Add(OtpTtl),
            AttemptCount = 0,
            MaxAttempts = MaxAttempts,
            CreatedAt = now,
            UpdatedAt = now,
        });

        return code;
    }

    public Task SendOtpEmailAsync(User user, string purpose, string code, CancellationToken cancellationToken) =>
        // The user asked for this code from a screen, so that screen's language wins over the stored one.
        SendOtpEmailAsync(user, purpose, code, headerAccessor.GetHeader("Accept-Language"), cancellationToken);

    public Task SendOtpEmailAsync(User user, string purpose, string code, string? acceptLanguage, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(user);

        var language = string.IsNullOrWhiteSpace(acceptLanguage) ? user.PreferredLanguage : acceptLanguage;
        var emailPurpose = purpose == OtpPurposes.ResetPassword
            ? EmailCodePurpose.PasswordReset
            : EmailCodePurpose.EmailVerification;
        return emailSender.SendCodeAsync(user.Email, emailPurpose, code, language, cancellationToken);
    }

    public static string ComputeHash(Guid userId, string purpose, string code)
    {
        var payload = $"{userId:N}:{OtpChannels.Email}:{purpose}:{code}";
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(payload));
        return Convert.ToHexStringLower(bytes);
    }

    public static bool VerifyHash(Guid userId, string purpose, string code, string storedHash)
    {
        var expected = ComputeHash(userId, purpose, code);
        var expectedBytes = Encoding.UTF8.GetBytes(expected);
        var storedBytes = Encoding.UTF8.GetBytes(storedHash);
        return expectedBytes.Length == storedBytes.Length
               && CryptographicOperations.FixedTimeEquals(expectedBytes, storedBytes);
    }
}
