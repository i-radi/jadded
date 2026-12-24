namespace Jadded.Application.Integrations;

public sealed class SmsOptions
{
    public const string SectionName = "Sms";
    public string TwilioAccountSid { get; set; } = string.Empty;
    public string TwilioAuthToken { get; set; } = string.Empty;
    public string TwilioVerifyServiceSid { get; set; } = string.Empty;
    public string StaticCode { get; set; } = string.Empty;

    public bool TwilioConfigured =>
        TwilioAccountSid.Length > 0 && TwilioAuthToken.Length > 0 && TwilioVerifyServiceSid.Length > 0;
}

public interface ISmsVerifier
{
    Task StartAsync(string phone, string? locale = null, string? channel = null, CancellationToken ct = default);
    Task<bool> CheckAsync(string phone, string code, CancellationToken ct = default);
}

public sealed class PushOptions
{
    public const string SectionName = "Push";
    public string ExpoUrl { get; set; } = "https://exp.host/--/api/v2/push/send";
    public int BatchSize { get; set; } = 50;
}

public sealed record PushMessage(
    string Token,
    string Title,
    string Body,
    IReadOnlyDictionary<string, string>? Data)
{
    public PushMessage(string token, string title, string body)
        : this(token, title, body, null)
    {
    }
}

public interface IPushSender
{
    Task<IReadOnlyCollection<string>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken ct = default);
}

public sealed class WhatsappOptions
{
    public const string SectionName = "Whatsapp";
    public string VerifyToken { get; set; } = string.Empty;
    public string AppSecret { get; set; } = string.Empty;
    public string ApiVersion { get; set; } = "v21.0";

    /// <summary>The WhatsApp Business phone number id that sends verification codes.</summary>
    public string PhoneNumberId { get; set; } = string.Empty;
    public string AccessToken { get; set; } = string.Empty;

    /// <summary>Name of the approved AUTHENTICATION template (copy-code button) and its language.</summary>
    public string OtpTemplateName { get; set; } = "jadded_otp";
    public string OtpTemplateLanguage { get; set; } = "ar";

    public bool IsOtpConfigured =>
        !string.IsNullOrWhiteSpace(PhoneNumberId)
        && !string.IsNullOrWhiteSpace(AccessToken)
        && !string.IsNullOrWhiteSpace(OtpTemplateName)
        && !string.IsNullOrWhiteSpace(OtpTemplateLanguage);
}

public sealed record WhatsappAccount(string PhoneNumberId, string AccessToken);
public sealed record WhatsappSendResult(bool Succeeded, string? MessageId = null, string? Error = null);

public interface IWhatsappGateway
{
    Task<WhatsappSendResult> SendTextAsync(WhatsappAccount account, string recipientPhone, string text, CancellationToken ct = default);

    /// <summary>
    /// Sends a one-time code through an approved AUTHENTICATION template, the only way Meta delivers
    /// business-initiated codes. <paramref name="recipientPhone"/> is country code + digits, no "+".
    /// </summary>
    Task<WhatsappSendResult> SendAuthenticationTemplateAsync(
        WhatsappAccount account,
        string recipientPhone,
        string templateName,
        string languageCode,
        string code,
        CancellationToken ct = default);
}

public sealed class OAuthOptions
{
    public const string SectionName = "OAuth";
    public OAuthProviderOptions Google { get; set; } = new();
    public AppleOAuthOptions Apple { get; set; } = new();
}

public class OAuthProviderOptions
{
    public List<string> ClientIds { get; set; } = [];
}

public sealed class AppleOAuthOptions : OAuthProviderOptions
{
    /// <summary>Only needed to revoke Apple tokens when an account is deleted.</summary>
    public string TeamId { get; set; } = string.Empty;

    public string KeyId { get; set; } = string.Empty;

    /// <summary>The Sign in with Apple <c>.p8</c> key (PEM; line breaks may be written as <c>\n</c>).</summary>
    public string PrivateKey { get; set; } = string.Empty;
}

public interface IAppleTokenRevoker
{
    /// <summary>Exchanges the authorization code and revokes the grant. Never throws; failures are logged.</summary>
    Task RevokeAsync(string authorizationCode, string? clientId, CancellationToken ct = default);
}

public sealed record ExternalIdentityClaims(
    string Provider,
    string Subject,
    string? Email,
    bool EmailVerified,
    string? FullName,
    DateTimeOffset? IssuedAt = null,
    string? Audience = null);

public interface IExternalIdentityVerifier
{
    Task<ExternalIdentityClaims?> VerifyGoogleIdTokenAsync(string idToken, CancellationToken ct = default);
    Task<ExternalIdentityClaims?> VerifyAppleIdTokenAsync(string idToken, CancellationToken ct = default);
}

public sealed class AiOptionsSettings
{
    public const string SectionName = "Ai";
    public string BaseUrl { get; set; } = "https://openrouter.ai/api/v1";
    public string OpenRouterApiKey { get; set; } = string.Empty;
    public string DefaultModel { get; set; } = "google/gemini-2.5-flash";
    public string VisionModel { get; set; } = "google/gemini-2.5-flash";
    public int TimeoutSeconds { get; set; } = 15;
    public int DocumentTimeoutSeconds { get; set; } = 90;
}

public sealed record AiChatMessage(string Role, string Content);
public sealed record AiChatOptions(double Temperature = 0.2, int MaxTokens = 1024, bool Online = false);
public sealed record AiFile(string FileName, string ContentType, byte[] Bytes);
public sealed record AiResult(bool Succeeded, string? Content, string? Model, string? Error);

public interface IAiClient
{
    Task<AiResult> ChatAsync(string model, IReadOnlyList<AiChatMessage> messages, AiChatOptions opts, CancellationToken ct = default);
    Task<AiResult> ChatWithFilesAsync(string model, string prompt, IReadOnlyList<AiFile> files, CancellationToken ct = default);
}

public sealed class ExchangeRateOptions
{
    public const string SectionName = "ExchangeRates";
    public string BaseUrl { get; set; } = "https://api.frankfurter.dev";
}

public sealed record ExchangeRateQuote(DateOnly Date, string BaseCurrency, string QuoteCurrency, decimal Rate);

public interface IExchangeRateProvider
{
    string SourceName { get; }
    Task<IReadOnlyList<ExchangeRateQuote>> GetLatestRatesAsync(string baseCurrency, IReadOnlyCollection<string> targetCurrencies, CancellationToken ct = default);
}
