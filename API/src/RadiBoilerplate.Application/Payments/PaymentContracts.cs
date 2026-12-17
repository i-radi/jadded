namespace RadiBoilerplate.Application.Payments;

public sealed class PaymentProviderOptions
{
    public const string SectionName = "PaymentProviders";

    public string DefaultProvider { get; set; } = "stub";
    public bool UseStubWhenUnconfigured { get; set; }
    public string StubWebhookSecret { get; set; } = string.Empty;

    public PaymobGatewayOptions PaymobEg { get; set; } = new() { BaseUrl = "https://accept.paymob.com" };
    public PaymobGatewayOptions PaymobKsa { get; set; } = new() { BaseUrl = "https://ksa.paymob.com" };
    public KashierGatewayOptions KashierEg { get; set; } = new() { BaseUrl = "https://api.kashier.io", RefundBaseUrl = "https://fep.kashier.io" };
    public MoyasarGatewayOptions MoyasarKsa { get; set; } = new() { BaseUrl = "https://api.moyasar.com" };
}

public sealed class PaymobGatewayOptions
{
    public string BaseUrl { get; set; } = string.Empty;
    public string PayoutBaseUrl { get; set; } = string.Empty;
    public string ApiKey { get; set; } = string.Empty;
    public string SecretKey { get; set; } = string.Empty;
    public string PublicKey { get; set; } = string.Empty;
    public string HmacSecret { get; set; } = string.Empty;
    public string IntegrationId { get; set; } = string.Empty;
    public string PayoutClientId { get; set; } = string.Empty;
    public string PayoutClientSecret { get; set; } = string.Empty;

    public bool IsConfigured => !string.IsNullOrWhiteSpace(SecretKey) && !string.IsNullOrWhiteSpace(BaseUrl);
}

public sealed class KashierGatewayOptions
{
    public string BaseUrl { get; set; } = string.Empty;
    public string RefundBaseUrl { get; set; } = string.Empty;
    public string ApiKey { get; set; } = string.Empty;
    public string SecretKey { get; set; } = string.Empty;
    public string MerchantId { get; set; } = string.Empty;
    public string Mode { get; set; } = "test";

    public bool IsConfigured => !string.IsNullOrWhiteSpace(SecretKey) && !string.IsNullOrWhiteSpace(ApiKey) && !string.IsNullOrWhiteSpace(BaseUrl);
}

public sealed class MoyasarGatewayOptions
{
    public string BaseUrl { get; set; } = string.Empty;
    public string SecretKey { get; set; } = string.Empty;
    public string PublishableKey { get; set; } = string.Empty;
    public string WebhookSecret { get; set; } = string.Empty;

    public bool IsConfigured => !string.IsNullOrWhiteSpace(SecretKey) && !string.IsNullOrWhiteSpace(BaseUrl);
}

public sealed record CreateCheckoutRequest(
    string ReferenceId,
    decimal Amount,
    string Currency,
    string CustomerEmail,
    string CustomerName,
    string? CustomerPhone,
    string? CallbackUrl,
    IReadOnlyDictionary<string, string>? Metadata)
{
    public CreateCheckoutRequest(
        string referenceId,
        decimal amount,
        string currency,
        string customerEmail,
        string customerName,
        string? customerPhone,
        string? callbackUrl)
        : this(referenceId, amount, currency, customerEmail, customerName, customerPhone, callbackUrl, null)
    {
    }
}

public sealed record CreateCheckoutResult(
    bool Succeeded,
    string ProviderCode,
    string ProviderReference,
    string? CheckoutUrl,
    string? ClientSecret,
    string? ErrorCode,
    string? ErrorMessage,
    bool OutcomeUnknown = false);

public sealed record RefundPaymentRequest(
    string ProviderTransactionId,
    decimal Amount,
    string Currency,
    string? Reason = null);

public sealed record RefundPaymentResult(
    bool Succeeded,
    string ProviderCode,
    string? ProviderRefundId,
    string? ErrorCode,
    string? ErrorMessage,
    bool OutcomeUnknown = false);

public sealed record WebhookVerificationResult(
    bool IsValid,
    string? EventType,
    string? ProviderTransactionId,
    string? MerchantReference,
    string? Status,
    decimal? Amount,
    string? Currency);

public sealed record CreatePayoutRequest(
    string ReferenceId,
    decimal Amount,
    string Currency,
    string RecipientName,
    string DestinationAccount,
    string BankOrWalletCode);

public sealed record CreatePayoutResult(
    bool Succeeded,
    string ProviderCode,
    string? ProviderPayoutId,
    string? ErrorCode,
    string? ErrorMessage,
    bool OutcomeUnknown = false);

public interface IPaymentProvider
{
    string ProviderCode { get; }
    Task<CreateCheckoutResult> CreateCheckoutAsync(CreateCheckoutRequest request, CancellationToken ct = default);
    Task<RefundPaymentResult> RefundAsync(RefundPaymentRequest request, CancellationToken ct = default);
    WebhookVerificationResult VerifyWebhook(string rawBody, IReadOnlyDictionary<string, string> headers, IReadOnlyDictionary<string, string> query);
}

public interface IPayoutProvider
{
    string ProviderCode { get; }
    Task<CreatePayoutResult> SendPayoutAsync(CreatePayoutRequest request, CancellationToken ct = default);
}

public interface IPaymentProviderResolver
{
    IPaymentProvider Resolve(string? providerCodeOrCountry = null);
}

public interface IPayoutProviderResolver
{
    IPayoutProvider Resolve(string? providerCodeOrCountry = null);
}
