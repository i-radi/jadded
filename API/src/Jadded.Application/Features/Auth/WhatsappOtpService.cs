using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Integrations;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public enum WhatsappOtpDelivery
{
    Sent,
    LoggedForDevelopment,
    Unavailable,
}

/// <summary>
/// One-time codes that prove a seller owns their WhatsApp number. Same rules as the email OTP:
/// 6 digits, only a SHA-256 hash is stored, 10-minute lifetime, 5 attempts, 60 s cooldown and 5 sends per hour.
/// Codes are delivered on WhatsApp only, never by SMS.
/// </summary>
public sealed partial class WhatsappOtpService(
    IApplicationDBContext db,
    IWhatsappGateway gateway,
    IOptions<WhatsappOptions> whatsappOptions,
    IOptions<DeploymentOptions> deployment,
    TimeProvider timeProvider,
    ILogger<WhatsappOtpService> logger)
{
    public const int ExpiresInSeconds = 600;
    public const int CooldownSeconds = 60;
    public const int MaxAttempts = 5;
    public const int MaxSendsPerHour = 5;

    private static readonly TimeSpan OtpTtl = TimeSpan.FromSeconds(ExpiresInSeconds);
    private static readonly TimeSpan CooldownWindow = TimeSpan.FromSeconds(CooldownSeconds);
    private static readonly TimeSpan RollingWindow = TimeSpan.FromHours(1);

    private bool IsDevelopment =>
        string.Equals(deployment.Value.Environment, "development", StringComparison.OrdinalIgnoreCase);

    /// <summary>False when no code could be delivered: the gateway is not configured outside Development.</summary>
    public bool CanDeliver => whatsappOptions.Value.IsOtpConfigured || IsDevelopment;

    public async Task<TimeSpan?> GetRateLimitRetryAfterAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var windowStart = now.Subtract(RollingWindow);

        var recentCreatedAt = await db.OtpCodes
            .AsNoTracking()
            .Where(x => x.UserId == userId
                        && x.Channel == OtpChannels.Whatsapp
                        && x.Purpose == OtpPurposes.VerifyWhatsappPhone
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
            return AtLeastOneSecond(CooldownWindow - sinceLast);
        }

        if (recentCreatedAt.Count >= MaxSendsPerHour)
        {
            return AtLeastOneSecond(recentCreatedAt[MaxSendsPerHour - 1].Add(RollingWindow) - now);
        }

        return null;
    }

    /// <summary>Invalidates earlier unused codes and stages a new one. The caller saves.</summary>
    public async Task<(OtpCode Entity, string Code)> PrepareOtpAsync(User user, string phone, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(user);
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var priorActive = await db.OtpCodes
            .Where(x => x.UserId == user.Id
                        && x.Channel == OtpChannels.Whatsapp
                        && x.Purpose == OtpPurposes.VerifyWhatsappPhone
                        && x.ConsumedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var prior in priorActive)
        {
            prior.ConsumedAt = now;
            prior.UpdatedAt = now;
        }

        var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6", CultureInfo.InvariantCulture);
        var entity = new OtpCode
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            Channel = OtpChannels.Whatsapp,
            Purpose = OtpPurposes.VerifyWhatsappPhone,
            Destination = phone,
            CodeHash = ComputeHash(user.Id, phone, code),
            ExpiresAt = now.Add(OtpTtl),
            AttemptCount = 0,
            MaxAttempts = MaxAttempts,
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.OtpCodes.Add(entity);
        return (entity, code);
    }

    public async Task<WhatsappOtpDelivery> DeliverAsync(Guid userId, string phone, string code, CancellationToken cancellationToken)
    {
        var options = whatsappOptions.Value;
        if (!options.IsOtpConfigured)
        {
            if (!IsDevelopment)
            {
                return WhatsappOtpDelivery.Unavailable;
            }

            // Development only, like the email "log" provider: there is no WhatsApp account to send from.
            LogDevelopmentCode(logger, userId, code);
            return WhatsappOtpDelivery.LoggedForDevelopment;
        }

        WhatsappSendResult result;
        try
        {
            result = await gateway.SendAuthenticationTemplateAsync(
                new WhatsappAccount(options.PhoneNumberId, options.AccessToken),
                ToWhatsappRecipient(phone),
                options.OtpTemplateName,
                options.OtpTemplateLanguage,
                code,
                cancellationToken);
        }
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            // Timeouts and unreadable responses count as "not delivered", not as a server error.
            result = new WhatsappSendResult(false, Error: ex.Message);
        }

        if (!result.Succeeded)
        {
            LogSendFailed(logger, userId, result.Error);
            return WhatsappOtpDelivery.Unavailable;
        }

        return WhatsappOtpDelivery.Sent;
    }

    /// <summary>WhatsApp expects the number as country code + digits, without "+" or a leading 0.</summary>
    public static string ToWhatsappRecipient(string phone)
    {
        ArgumentNullException.ThrowIfNull(phone);
        var digits = new string(phone.Where(char.IsAsciiDigit).ToArray());
        return digits.StartsWith('0') ? string.Concat("20", digits.AsSpan(1)) : digits;
    }

    public static string ComputeHash(Guid userId, string phone, string code)
    {
        var payload = $"{userId:N}:{OtpChannels.Whatsapp}:{OtpPurposes.VerifyWhatsappPhone}:{phone}:{code}";
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(payload)));
    }

    public static bool VerifyHash(Guid userId, string phone, string code, string storedHash)
    {
        ArgumentNullException.ThrowIfNull(storedHash);
        var expectedBytes = Encoding.UTF8.GetBytes(ComputeHash(userId, phone, code));
        var storedBytes = Encoding.UTF8.GetBytes(storedHash);
        return expectedBytes.Length == storedBytes.Length
               && CryptographicOperations.FixedTimeEquals(expectedBytes, storedBytes);
    }

    private static TimeSpan AtLeastOneSecond(TimeSpan remaining) =>
        remaining > TimeSpan.FromSeconds(1) ? remaining : TimeSpan.FromSeconds(1);

    [LoggerMessage(Level = LogLevel.Warning, Message = "WhatsApp is not configured (Development): verification code for UserId={UserId} is {Code}")]
    private static partial void LogDevelopmentCode(ILogger logger, Guid userId, string code);

    [LoggerMessage(Level = LogLevel.Error, Message = "WhatsApp verification code could not be sent for UserId={UserId}: {Error}")]
    private static partial void LogSendFailed(ILogger logger, Guid userId, string? error);
}
