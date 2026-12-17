using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Payments;
using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Infrastructure.Payments;

public sealed class StubPaymentProviderAdapter(
    IOptions<PaymentProviderOptions> options,
    IOptions<TestToolsOptions> testTools) : IPaymentProvider
{
    public const string Code = "stub";
    public string ProviderCode => Code;

    public Task<CreateCheckoutResult> CreateCheckoutAsync(CreateCheckoutRequest request, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!testTools.Value.Enabled)
        {
            return Task.FromResult(new CreateCheckoutResult(
                false,
                Code,
                request.ReferenceId,
                null,
                null,
                ApiErrorCodes.PaymentFailed,
                "Stub payment adapter is disabled when TestTools:Enabled is false."));
        }

        var token = $"stub_tx_{Guid.NewGuid():N}";
        return Task.FromResult(new CreateCheckoutResult(
            true,
            Code,
            token,
            $"https://stub.payments.local/checkout/{token}?ref={Uri.EscapeDataString(request.ReferenceId)}",
            token,
            null,
            null));
    }

    public Task<RefundPaymentResult> RefundAsync(RefundPaymentRequest request, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!testTools.Value.Enabled)
        {
            return Task.FromResult(new RefundPaymentResult(
                false,
                Code,
                null,
                ApiErrorCodes.PaymentFailed,
                "Stub refund adapter is disabled when TestTools:Enabled is false."));
        }

        return Task.FromResult(new RefundPaymentResult(true, Code, $"stub_rf_{Guid.NewGuid():N}", null, null));
    }

    public WebhookVerificationResult VerifyWebhook(
        string rawBody,
        IReadOnlyDictionary<string, string> headers,
        IReadOnlyDictionary<string, string> query)
    {
        if (!testTools.Value.Enabled)
        {
            return new WebhookVerificationResult(false, null, null, null, null, null, null);
        }

        var secret = options.Value.StubWebhookSecret;
        if (!string.IsNullOrWhiteSpace(secret))
        {
            headers.TryGetValue("X-Stub-Signature", out var providedSig);
            var expectedSig = Convert.ToHexStringLower(
                HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(rawBody ?? string.Empty)));
            if (string.IsNullOrWhiteSpace(providedSig)
                || !CryptographicOperations.FixedTimeEquals(
                    Encoding.UTF8.GetBytes(providedSig.Trim().ToLowerInvariant()),
                    Encoding.UTF8.GetBytes(expectedSig)))
            {
                return new WebhookVerificationResult(false, null, null, null, null, null, null);
            }
        }

        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(rawBody) ? "{}" : rawBody);
            var root = doc.RootElement;
            var eventType = root.TryGetProperty("eventType", out var ev) ? ev.GetString() : "payment.succeeded";
            var txId = root.TryGetProperty("transactionId", out var tx) ? tx.GetString() : null;
            var reference = root.TryGetProperty("referenceId", out var rf) ? rf.GetString() : null;
            var status = root.TryGetProperty("status", out var st) ? st.GetString() : "paid";
            decimal? amount = root.TryGetProperty("amount", out var am) && am.TryGetDecimal(out var dec) ? dec : null;
            var currency = root.TryGetProperty("currency", out var cur) ? cur.GetString() : null;
            return new WebhookVerificationResult(true, eventType, txId, reference, status, amount, currency);
        }
        catch (JsonException)
        {
            return new WebhookVerificationResult(false, null, null, null, null, null, null);
        }
    }
}

public sealed class StubPayoutProviderAdapter(IOptions<TestToolsOptions> testTools) : IPayoutProvider
{
    public const string Code = "stub";
    public string ProviderCode => Code;

    public Task<CreatePayoutResult> SendPayoutAsync(CreatePayoutRequest request, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!testTools.Value.Enabled)
        {
            return Task.FromResult(new CreatePayoutResult(
                false,
                Code,
                null,
                ApiErrorCodes.PaymentFailed,
                "Stub payout adapter is disabled when TestTools:Enabled is false."));
        }

        return Task.FromResult(new CreatePayoutResult(true, Code, $"stub_po_{Guid.NewGuid():N}", null, null));
    }
}
