using System.Globalization;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Payments;
using Jadded.Domain.Commons;
using Jadded.Infrastructure.Http;

namespace Jadded.Infrastructure.Payments;

public sealed class KashierPaymentProviderAdapter(
    IKashierRefitApi api,
    IKashierFepRefitApi fepApi,
    IOptions<PaymentProviderOptions> options) : IPaymentProvider, IPayoutProvider
{
    public const string Code = "kashier_eg";
    public string ProviderCode => Code;
    private KashierGatewayOptions Gateway => options.Value.KashierEg;

    public async Task<CreateCheckoutResult> CreateCheckoutAsync(CreateCheckoutRequest request, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!Gateway.IsConfigured)
        {
            return new CreateCheckoutResult(false, Code, request.ReferenceId, null, null, ApiErrorCodes.PaymentFailed, "Kashier is not configured.");
        }

        try
        {
            using var response = await api.CreatePaymentSessionAsync(Gateway.SecretKey, Gateway.ApiKey, new
            {
                amount = request.Amount.ToString("0.00", CultureInfo.InvariantCulture),
                currency = request.Currency.ToUpperInvariant(),
                order = request.ReferenceId,
                merchantId = Gateway.MerchantId,
                mode = Gateway.Mode,
                redirectUrl = request.CallbackUrl,
                customer = new
                {
                    email = request.CustomerEmail,
                    name = request.CustomerName,
                },
            }, ct);

            if (!response.IsSuccessStatusCode)
            {
                return PaymentHttpOutcome.IsDefinitiveRefusal(response.StatusCode)
                    ? new CreateCheckoutResult(false, Code, request.ReferenceId, null, null, ApiErrorCodes.PaymentFailed, $"Kashier refused checkout ({(int)response.StatusCode}).")
                    : PaymentHttpOutcome.UnknownCheckout(Code, request.ReferenceId, $"Kashier returned {(int)response.StatusCode}.");
            }

            var json = await response.Content.ReadFromJsonAsync<JsonElement>(ct);
            var sessionUrl = json.TryGetProperty("sessionUrl", out var url) ? url.GetString() : null;
            var sessionId = json.TryGetProperty("_id", out var idEl) ? idEl.GetString() : request.ReferenceId;
            return new CreateCheckoutResult(true, Code, sessionId ?? request.ReferenceId, sessionUrl, null, null, null);
        }
        catch (Exception ex) when (PaymentHttpOutcome.IsNoResponse(ex, ct))
        {
            return PaymentHttpOutcome.UnknownCheckout(Code, request.ReferenceId, ex.Message);
        }
    }

    public async Task<RefundPaymentResult> RefundAsync(RefundPaymentRequest request, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!Gateway.IsConfigured)
        {
            return new RefundPaymentResult(false, Code, null, ApiErrorCodes.PaymentFailed, "Kashier is not configured.");
        }

        try
        {
            using var response = await fepApi.RefundOrderAsync(request.ProviderTransactionId, Gateway.SecretKey, Gateway.ApiKey, new
            {
                amount = request.Amount.ToString("0.00", CultureInfo.InvariantCulture),
                reason = request.Reason,
            }, ct);

            if (!response.IsSuccessStatusCode)
            {
                return PaymentHttpOutcome.IsDefinitiveRefusal(response.StatusCode)
                    ? new RefundPaymentResult(false, Code, null, ApiErrorCodes.PaymentFailed, $"Kashier refused refund ({(int)response.StatusCode}).")
                    : PaymentHttpOutcome.UnknownRefund(Code, $"Kashier refund returned {(int)response.StatusCode}.");
            }

            var json = await response.Content.ReadFromJsonAsync<JsonElement>(ct);
            var refundId = json.TryGetProperty("refundId", out var idEl) ? idEl.GetString() : request.ProviderTransactionId;
            return new RefundPaymentResult(true, Code, refundId, null, null);
        }
        catch (Exception ex) when (PaymentHttpOutcome.IsNoResponse(ex, ct))
        {
            return PaymentHttpOutcome.UnknownRefund(Code, ex.Message);
        }
    }

    public WebhookVerificationResult VerifyWebhook(
        string rawBody,
        IReadOnlyDictionary<string, string> headers,
        IReadOnlyDictionary<string, string> query)
    {
        if (string.IsNullOrWhiteSpace(Gateway.ApiKey) || !headers.TryGetValue("x-kashier-signature", out var signature))
        {
            return new WebhookVerificationResult(false, null, null, null, null, null, null);
        }

        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(rawBody) ? "{}" : rawBody);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object
                || !root.TryGetProperty("data", out var data)
                || data.ValueKind != JsonValueKind.Object)
            {
                return new WebhookVerificationResult(false, null, null, null, null, null, null);
            }

            var payload = BuildSignaturePayload(data);
            if (payload is null)
            {
                return new WebhookVerificationResult(false, null, null, null, null, null, null);
            }

            var computed = Convert.ToHexStringLower(
                HMACSHA256.HashData(Encoding.UTF8.GetBytes(Gateway.ApiKey), Encoding.UTF8.GetBytes(payload)));
            var valid = CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(computed),
                Encoding.UTF8.GetBytes(signature.Trim().ToLowerInvariant()));

            var eventName = root.TryGetProperty("event", out var ev) && ev.ValueKind == JsonValueKind.String ? ev.GetString() : null;
            var txId = StringOrNull(data, "transactionId");
            var merchantOrder = StringOrNull(data, "merchantOrderId");
            var rawStatus = StringOrNull(data, "status");
            decimal? amount = data.TryGetProperty("amount", out var am) && am.ValueKind == JsonValueKind.Number && am.TryGetDecimal(out var dec)
                ? dec
                : null;
            var currency = StringOrNull(data, "currency");

            // Kashier sends the same `event` for success and failure, and SUCCESS also arrives for refunds and
            // voids. Only a successful `pay` event is a completed payment.
            var paid = string.Equals(eventName, "pay", StringComparison.Ordinal)
                       && string.Equals(rawStatus, "SUCCESS", StringComparison.OrdinalIgnoreCase);
            var status = paid ? "paid" : $"{eventName ?? "unknown"}:{rawStatus ?? "unknown"}".ToLowerInvariant();

            return new WebhookVerificationResult(valid, eventName, txId, merchantOrder, status, amount, currency);
        }
        catch (JsonException)
        {
            return new WebhookVerificationResult(false, null, null, null, null, null, null);
        }
    }

    /// <summary>
    /// Kashier webhook signature input: the keys named in <c>data.signatureKeys</c>, sorted, each rendered as
    /// <c>key=url-encoded value</c> and joined with <c>&amp;</c>. Returns null when the key list is missing,
    /// empty, or names a field that is absent or not a scalar.
    /// https://developers.kashier.io/docs/webhooks
    /// </summary>
    public static string? BuildSignaturePayload(JsonElement data)
    {
        if (data.ValueKind != JsonValueKind.Object
            || !data.TryGetProperty("signatureKeys", out var keysElement)
            || keysElement.ValueKind != JsonValueKind.Array)
        {
            return null;
        }

        var keys = new List<string>();
        foreach (var key in keysElement.EnumerateArray())
        {
            if (key.ValueKind != JsonValueKind.String || string.IsNullOrEmpty(key.GetString()))
            {
                return null;
            }

            keys.Add(key.GetString()!);
        }

        if (keys.Count == 0)
        {
            return null;
        }

        keys.Sort(StringComparer.Ordinal);

        var builder = new StringBuilder(256);
        foreach (var key in keys)
        {
            if (!data.TryGetProperty(key, out var value))
            {
                return null;
            }

            string text;
            switch (value.ValueKind)
            {
                case JsonValueKind.String:
                    text = value.GetString() ?? string.Empty;
                    break;
                case JsonValueKind.Number:
                    text = value.GetRawText();
                    break;
                case JsonValueKind.True:
                    text = "true";
                    break;
                case JsonValueKind.False:
                    text = "false";
                    break;
                default:
                    return null;
            }

            if (builder.Length > 0)
            {
                builder.Append('&');
            }

            builder.Append(key).Append('=').Append(Uri.EscapeDataString(text));
        }

        return builder.ToString();
    }

    private static string? StringOrNull(JsonElement data, string name) =>
        data.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

    public async Task<CreatePayoutResult> SendPayoutAsync(CreatePayoutRequest request, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!Gateway.IsConfigured)
        {
            return new CreatePayoutResult(false, Code, null, ApiErrorCodes.PaymentFailed, "Kashier is not configured.");
        }

        try
        {
            using var response = await api.CreateTransferAsync(Gateway.SecretKey, Gateway.ApiKey, new
            {
                reference = request.ReferenceId,
                amount = request.Amount,
                currency = request.Currency.ToUpperInvariant(),
                recipientName = request.RecipientName,
                account = request.DestinationAccount,
                bankCode = request.BankOrWalletCode,
            }, ct);

            if (!response.IsSuccessStatusCode)
            {
                return PaymentHttpOutcome.IsDefinitiveRefusal(response.StatusCode)
                    ? new CreatePayoutResult(false, Code, null, ApiErrorCodes.PaymentFailed, $"Kashier transfer refused ({(int)response.StatusCode}).")
                    : PaymentHttpOutcome.UnknownPayout(Code, $"Kashier transfer returned {(int)response.StatusCode}.");
            }

            var json = await response.Content.ReadFromJsonAsync<JsonElement>(ct);
            var transferId = json.TryGetProperty("transferId", out var tid) ? tid.GetString() : request.ReferenceId;
            return new CreatePayoutResult(true, Code, transferId, null, null);
        }
        catch (Exception ex) when (PaymentHttpOutcome.IsNoResponse(ex, ct))
        {
            return PaymentHttpOutcome.UnknownPayout(Code, ex.Message);
        }
    }
}

public sealed class MoyasarPaymentProviderAdapter(
    IMoyasarRefitApi api,
    IOptions<PaymentProviderOptions> options) : IPaymentProvider
{
    public const string Code = "moyasar_ksa";
    public string ProviderCode => Code;
    private MoyasarGatewayOptions Gateway => options.Value.MoyasarKsa;

    public async Task<CreateCheckoutResult> CreateCheckoutAsync(CreateCheckoutRequest request, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!Gateway.IsConfigured)
        {
            return new CreateCheckoutResult(false, Code, request.ReferenceId, null, null, ApiErrorCodes.PaymentFailed, "Moyasar is not configured.");
        }

        var basic = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{Gateway.SecretKey}:"));
        var amountHalalas = (long)Math.Round(request.Amount * 100m, MidpointRounding.AwayFromZero);

        try
        {
            using var response = await api.CreatePaymentAsync($"Basic {basic}", new
            {
                amount = amountHalalas,
                currency = request.Currency.ToUpperInvariant(),
                description = $"Order {request.ReferenceId}",
                callback_url = request.CallbackUrl,
                metadata = request.Metadata,
            }, ct);

            if (!response.IsSuccessStatusCode)
            {
                return PaymentHttpOutcome.IsDefinitiveRefusal(response.StatusCode)
                    ? new CreateCheckoutResult(false, Code, request.ReferenceId, null, null, ApiErrorCodes.PaymentFailed, $"Moyasar refused checkout ({(int)response.StatusCode}).")
                    : PaymentHttpOutcome.UnknownCheckout(Code, request.ReferenceId, $"Moyasar returned {(int)response.StatusCode}.");
            }

            var json = await response.Content.ReadFromJsonAsync<JsonElement>(ct);
            var id = json.TryGetProperty("id", out var idEl) ? idEl.GetString() : request.ReferenceId;
            var txUrl = json.TryGetProperty("source", out var src) && src.TryGetProperty("transaction_url", out var urlEl)
                ? urlEl.GetString()
                : null;
            return new CreateCheckoutResult(true, Code, id ?? request.ReferenceId, txUrl, null, null, null);
        }
        catch (Exception ex) when (PaymentHttpOutcome.IsNoResponse(ex, ct))
        {
            return PaymentHttpOutcome.UnknownCheckout(Code, request.ReferenceId, ex.Message);
        }
    }

    public async Task<RefundPaymentResult> RefundAsync(RefundPaymentRequest request, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!Gateway.IsConfigured)
        {
            return new RefundPaymentResult(false, Code, null, ApiErrorCodes.PaymentFailed, "Moyasar is not configured.");
        }

        var basic = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{Gateway.SecretKey}:"));
        var amountHalalas = (long)Math.Round(request.Amount * 100m, MidpointRounding.AwayFromZero);

        try
        {
            using var response = await api.RefundPaymentAsync(request.ProviderTransactionId, $"Basic {basic}", new { amount = amountHalalas }, ct);
            if (!response.IsSuccessStatusCode)
            {
                return PaymentHttpOutcome.IsDefinitiveRefusal(response.StatusCode)
                    ? new RefundPaymentResult(false, Code, null, ApiErrorCodes.PaymentFailed, $"Moyasar refused refund ({(int)response.StatusCode}).")
                    : PaymentHttpOutcome.UnknownRefund(Code, $"Moyasar refund returned {(int)response.StatusCode}.");
            }

            var json = await response.Content.ReadFromJsonAsync<JsonElement>(ct);
            var id = json.TryGetProperty("id", out var idEl) ? idEl.GetString() : request.ProviderTransactionId;
            return new RefundPaymentResult(true, Code, id, null, null);
        }
        catch (Exception ex) when (PaymentHttpOutcome.IsNoResponse(ex, ct))
        {
            return PaymentHttpOutcome.UnknownRefund(Code, ex.Message);
        }
    }

    public WebhookVerificationResult VerifyWebhook(
        string rawBody,
        IReadOnlyDictionary<string, string> headers,
        IReadOnlyDictionary<string, string> query)
    {
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(rawBody) ? "{}" : rawBody);
            var root = doc.RootElement;
            var secretToken = root.TryGetProperty("secret_token", out var st) ? st.GetString() : null;
            var valid = !string.IsNullOrWhiteSpace(Gateway.WebhookSecret)
                && string.Equals(secretToken, Gateway.WebhookSecret, StringComparison.Ordinal);

            var data = root.TryGetProperty("data", out var d) ? d : root;
            var id = data.TryGetProperty("id", out var idEl) ? idEl.GetString() : null;
            var status = data.TryGetProperty("status", out var statusEl) ? statusEl.GetString() : null;
            decimal? amount = data.TryGetProperty("amount", out var am) && am.TryGetDecimal(out var dec) ? dec / 100m : null;
            var currency = data.TryGetProperty("currency", out var cur) ? cur.GetString() : null;
            return new WebhookVerificationResult(valid, root.TryGetProperty("type", out var tp) ? tp.GetString() : null, id, null, status, amount, currency);
        }
        catch (JsonException)
        {
            return new WebhookVerificationResult(false, null, null, null, null, null, null);
        }
    }
}

public sealed class PaymentProviderResolver(
    IOptions<PaymentProviderOptions> options,
    IOptions<TestToolsOptions> testTools,
    PaymobPaymentProviderAdapter paymobEg,
    PaymobPaymentProviderAdapter paymobKsa,
    KashierPaymentProviderAdapter kashierEg,
    MoyasarPaymentProviderAdapter moyasarKsa,
    StubPaymentProviderAdapter stubPayment,
    PaymobSendPayoutAdapter paymobSendEg,
    PaymobSendPayoutAdapter paymobSendKsa,
    StubPayoutProviderAdapter stubPayout) : IPaymentProviderResolver, IPayoutProviderResolver
{
    private readonly PaymentProviderOptions _options = options.Value;

    IPaymentProvider IPaymentProviderResolver.Resolve(string? providerCodeOrCountry)
    {
        var key = (providerCodeOrCountry ?? _options.DefaultProvider).Trim().ToLowerInvariant();
        if (key == StubPaymentProviderAdapter.Code)
        {
            return EnsureStubAllowed(stubPayment);
        }

        return key switch
        {
            "paymob_eg" or "eg" when _options.PaymobEg.IsConfigured => paymobEg,
            "kashier_eg" or "kashier" when _options.KashierEg.IsConfigured => kashierEg,
            "paymob_ksa" or "sa" or "ksa" when _options.PaymobKsa.IsConfigured => paymobKsa,
            "moyasar_ksa" or "moyasar" when _options.MoyasarKsa.IsConfigured => moyasarKsa,
            _ when testTools.Value.Enabled && _options.UseStubWhenUnconfigured => stubPayment,
            _ => throw new InvalidOperationException($"No payment provider configured for '{key}'."),
        };
    }

    IPayoutProvider IPayoutProviderResolver.Resolve(string? providerCodeOrCountry)
    {
        var key = (providerCodeOrCountry ?? _options.DefaultProvider).Trim().ToLowerInvariant();
        if (key == StubPayoutProviderAdapter.Code)
        {
            return EnsureStubAllowed(stubPayout);
        }

        return key switch
        {
            "paymob_eg" or "eg" when !string.IsNullOrWhiteSpace(_options.PaymobEg.PayoutClientId) => paymobSendEg,
            "kashier_eg" or "kashier" when _options.KashierEg.IsConfigured => kashierEg,
            "paymob_ksa" or "sa" or "ksa" when !string.IsNullOrWhiteSpace(_options.PaymobKsa.PayoutClientId) => paymobSendKsa,
            _ when testTools.Value.Enabled && _options.UseStubWhenUnconfigured => stubPayout,
            _ => throw new InvalidOperationException($"No payout provider configured for '{key}'."),
        };
    }

    private T EnsureStubAllowed<T>(T stub) =>
        testTools.Value.Enabled
            ? stub
            : throw new InvalidOperationException("Stub payment provider cannot be used when TestTools:Enabled is false.");
}
