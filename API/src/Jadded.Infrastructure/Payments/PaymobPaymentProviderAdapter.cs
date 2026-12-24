using System.Globalization;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using Jadded.Application.Payments;
using Jadded.Domain.Commons;
using Jadded.Infrastructure.Http;

namespace Jadded.Infrastructure.Payments;

public sealed class PaymobPaymentProviderAdapter(
    IPaymobRefitApi api,
    PaymobGatewayOptions gateway,
    string providerCode) : IPaymentProvider
{
    public string ProviderCode => providerCode;

    public async Task<CreateCheckoutResult> CreateCheckoutAsync(CreateCheckoutRequest request, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!gateway.IsConfigured)
        {
            return new CreateCheckoutResult(false, ProviderCode, request.ReferenceId, null, null, ApiErrorCodes.PaymentFailed, $"{ProviderCode} is not configured.");
        }

        var amountCents = (long)Math.Round(request.Amount * 100m, MidpointRounding.AwayFromZero);
        var nameParts = request.CustomerName.Trim().Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
        var payload = new
        {
            amount = amountCents,
            currency = request.Currency.ToUpperInvariant(),
            payment_methods = int.TryParse(gateway.IntegrationId, out var intId) ? new[] { intId } : Array.Empty<int>(),
            billing_data = new
            {
                first_name = nameParts.Length > 0 ? nameParts[0] : "User",
                last_name = nameParts.Length > 1 ? nameParts[1] : "Customer",
                email = request.CustomerEmail,
                phone_number = request.CustomerPhone ?? "+201000000000",
            },
            special_reference = request.ReferenceId,
            redirection_url = request.CallbackUrl,
            extras = request.Metadata,
        };

        try
        {
            using var response = await api.CreateIntentionAsync($"Token {gateway.SecretKey}", payload, ct);
            var body = await response.Content.ReadAsStringAsync(ct);

            if (!response.IsSuccessStatusCode)
            {
                return PaymentHttpOutcome.IsDefinitiveRefusal(response.StatusCode)
                    ? new CreateCheckoutResult(false, ProviderCode, request.ReferenceId, null, null, ApiErrorCodes.PaymentFailed, $"Paymob refused checkout ({(int)response.StatusCode}).")
                    : PaymentHttpOutcome.UnknownCheckout(ProviderCode, request.ReferenceId, $"Paymob returned {(int)response.StatusCode}.");
            }

            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            var clientSecret = root.TryGetProperty("client_secret", out var cs) ? cs.GetString() : null;
            var id = root.TryGetProperty("id", out var idEl) ? idEl.ToString() : request.ReferenceId;
            var checkoutUrl = !string.IsNullOrWhiteSpace(clientSecret) && !string.IsNullOrWhiteSpace(gateway.PublicKey)
                ? $"{gateway.BaseUrl.TrimEnd('/')}/unifiedcheckout/?publicKey={Uri.EscapeDataString(gateway.PublicKey)}&clientSecret={Uri.EscapeDataString(clientSecret)}"
                : null;

            return new CreateCheckoutResult(true, ProviderCode, id, checkoutUrl, clientSecret, null, null);
        }
        catch (Exception ex) when (PaymentHttpOutcome.IsNoResponse(ex, ct))
        {
            return PaymentHttpOutcome.UnknownCheckout(ProviderCode, request.ReferenceId, ex.Message);
        }
    }

    public async Task<RefundPaymentResult> RefundAsync(RefundPaymentRequest request, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!gateway.IsConfigured)
        {
            return new RefundPaymentResult(false, ProviderCode, null, ApiErrorCodes.PaymentFailed, $"{ProviderCode} is not configured.");
        }

        var amountCents = (long)Math.Round(request.Amount * 100m, MidpointRounding.AwayFromZero);
        try
        {
            using var response = await api.RefundAsync($"Token {gateway.SecretKey}", new
            {
                transaction_id = request.ProviderTransactionId,
                amount_cents = amountCents,
            }, ct);

            if (!response.IsSuccessStatusCode)
            {
                return PaymentHttpOutcome.IsDefinitiveRefusal(response.StatusCode)
                    ? new RefundPaymentResult(false, ProviderCode, null, ApiErrorCodes.PaymentFailed, $"Paymob refused refund ({(int)response.StatusCode}).")
                    : PaymentHttpOutcome.UnknownRefund(ProviderCode, $"Paymob refund returned {(int)response.StatusCode}.");
            }

            var json = await response.Content.ReadFromJsonAsync<JsonElement>(ct);
            var refundId = json.TryGetProperty("id", out var idEl) ? idEl.ToString() : null;
            return new RefundPaymentResult(true, ProviderCode, refundId, null, null);
        }
        catch (Exception ex) when (PaymentHttpOutcome.IsNoResponse(ex, ct))
        {
            return PaymentHttpOutcome.UnknownRefund(ProviderCode, ex.Message);
        }
    }

    public WebhookVerificationResult VerifyWebhook(
        string rawBody,
        IReadOnlyDictionary<string, string> headers,
        IReadOnlyDictionary<string, string> query)
    {
        if (string.IsNullOrWhiteSpace(gateway.HmacSecret) || !query.TryGetValue("hmac", out var providedHmac))
        {
            return new WebhookVerificationResult(false, null, null, null, null, null, null);
        }

        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(rawBody) ? "{}" : rawBody);
            if (doc.RootElement.ValueKind != JsonValueKind.Object
                || !doc.RootElement.TryGetProperty("obj", out var obj)
                || obj.ValueKind != JsonValueKind.Object)
            {
                return new WebhookVerificationResult(false, null, null, null, null, null, null);
            }

            var payload = BuildTransactionHmacPayload(obj);
            if (payload is null)
            {
                return new WebhookVerificationResult(false, null, null, null, null, null, null);
            }

            var computed = Convert.ToHexStringLower(
                HMACSHA512.HashData(Encoding.UTF8.GetBytes(gateway.HmacSecret), Encoding.UTF8.GetBytes(payload)));
            var matches = CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(computed),
                Encoding.UTF8.GetBytes(providedHmac.Trim().ToLowerInvariant()));

            var txId = obj.TryGetProperty("id", out var idEl) ? ScalarText(idEl) : null;
            var merchantRef = obj.TryGetProperty("order", out var ord)
                              && ord.ValueKind == JsonValueKind.Object
                              && ord.TryGetProperty("merchant_order_id", out var mr)
                              && mr.ValueKind != JsonValueKind.Null
                ? ScalarText(mr)
                : null;
            var amount = obj.TryGetProperty("amount_cents", out var ac) && ac.ValueKind == JsonValueKind.Number && ac.TryGetDecimal(out var dec)
                ? dec / 100m
                : (decimal?)null;
            var currency = obj.TryGetProperty("currency", out var cur) && cur.ValueKind == JsonValueKind.String ? cur.GetString() : null;

            // A payment only counts when it succeeded, is final, and was not reversed.
            var paid = IsTrue(obj, "success")
                       && !IsTrue(obj, "pending")
                       && !IsTrue(obj, "is_refunded")
                       && !IsTrue(obj, "is_voided")
                       && !IsTrue(obj, "error_occured");

            return new WebhookVerificationResult(matches, paid ? "payment.succeeded" : "payment.failed", txId, merchantRef, paid ? "paid" : "failed", amount, currency);
        }
        catch (JsonException)
        {
            return new WebhookVerificationResult(false, null, null, null, null, null, null);
        }
    }

    /// <summary>
    /// Paymob "Transaction Processed" callback HMAC input: the values of these keys of <c>obj</c>, in this
    /// documented order, concatenated with no separator. The order is Paymob's, not a strict sort.
    /// https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac/hmac-transaction-callback
    /// </summary>
    private static readonly string[][] TransactionHmacKeys =
    [
        ["amount_cents"],
        ["created_at"],
        ["currency"],
        ["error_occured"],
        ["has_parent_transaction"],
        ["id"],
        ["integration_id"],
        ["is_3d_secure"],
        ["is_auth"],
        ["is_capture"],
        ["is_refunded"],
        ["is_standalone_payment"],
        ["is_voided"],
        ["order", "id"],
        ["owner"],
        ["pending"],
        ["source_data", "pan"],
        ["source_data", "sub_type"],
        ["source_data", "type"],
        ["success"],
    ];

    /// <summary>Returns the string Paymob signs for a transaction callback, or null when a signed key is absent.</summary>
    public static string? BuildTransactionHmacPayload(JsonElement obj)
    {
        var builder = new StringBuilder(256);
        foreach (var path in TransactionHmacKeys)
        {
            var current = obj;
            foreach (var segment in path)
            {
                if (current.ValueKind != JsonValueKind.Object || !current.TryGetProperty(segment, out current))
                {
                    return null;
                }
            }

            builder.Append(ScalarText(current));
        }

        return builder.ToString();
    }

    private static bool IsTrue(JsonElement obj, string name) =>
        obj.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.True;

    // Booleans as lowercase true/false and numbers as sent, matching Paymob's worked example.
    // The docs do not say how null is rendered; it is treated as an empty string.
    private static string ScalarText(JsonElement value) => value.ValueKind switch
    {
        JsonValueKind.String => value.GetString() ?? string.Empty,
        JsonValueKind.True => "true",
        JsonValueKind.False => "false",
        JsonValueKind.Null or JsonValueKind.Undefined => string.Empty,
        _ => value.GetRawText(),
    };
}

public sealed class PaymobSendPayoutAdapter(
    IPaymobRefitApi api,
    PaymobGatewayOptions gateway,
    string providerCode) : IPayoutProvider
{
    public string ProviderCode => providerCode;

    public async Task<CreatePayoutResult> SendPayoutAsync(CreatePayoutRequest request, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (string.IsNullOrWhiteSpace(gateway.PayoutClientId) || string.IsNullOrWhiteSpace(gateway.PayoutClientSecret))
        {
            return new CreatePayoutResult(false, ProviderCode, null, ApiErrorCodes.PaymentFailed, $"{ProviderCode} payout credentials are not configured.");
        }

        try
        {
            var basic = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{gateway.PayoutClientId}:{gateway.PayoutClientSecret}"));
            using var tokenRes = await api.RequestPayoutTokenAsync($"Basic {basic}", new Dictionary<string, string>
            {
                ["grant_type"] = "client_credentials",
            }, ct);
            if (!tokenRes.IsSuccessStatusCode)
            {
                return PaymentHttpOutcome.UnknownPayout(ProviderCode, $"Payout auth failed ({(int)tokenRes.StatusCode}).");
            }

            var tokenDoc = await tokenRes.Content.ReadFromJsonAsync<JsonElement>(ct);
            var accessToken = tokenDoc.GetProperty("access_token").GetString();

            using var disburseRes = await api.DisburseAsync($"Bearer {accessToken}", new
            {
                issuer = request.BankOrWalletCode,
                amount = request.Amount.ToString("0.00", CultureInfo.InvariantCulture),
                msisdn = request.DestinationAccount,
                full_name = request.RecipientName,
                client_reference_id = request.ReferenceId,
            }, ct);

            if (!disburseRes.IsSuccessStatusCode)
            {
                return PaymentHttpOutcome.IsDefinitiveRefusal(disburseRes.StatusCode)
                    ? new CreatePayoutResult(false, ProviderCode, null, ApiErrorCodes.PaymentFailed, $"Paymob payout refused ({(int)disburseRes.StatusCode}).")
                    : PaymentHttpOutcome.UnknownPayout(ProviderCode, $"Paymob payout returned {(int)disburseRes.StatusCode}.");
            }

            var resJson = await disburseRes.Content.ReadFromJsonAsync<JsonElement>(ct);
            var payoutId = resJson.TryGetProperty("transaction_id", out var tid) ? tid.ToString() : request.ReferenceId;
            return new CreatePayoutResult(true, ProviderCode, payoutId, null, null);
        }
        catch (Exception ex) when (PaymentHttpOutcome.IsNoResponse(ex, ct))
        {
            return PaymentHttpOutcome.UnknownPayout(ProviderCode, ex.Message);
        }
    }
}
