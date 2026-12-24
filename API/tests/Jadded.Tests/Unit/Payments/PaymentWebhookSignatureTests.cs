using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using Jadded.Application.Payments;
using Jadded.Infrastructure.Http;
using Jadded.Infrastructure.Payments;

namespace Jadded.Tests.Unit.Payments;

/// <summary>
/// Signature checks built from the providers' published webhook documentation:
/// Paymob "HMAC Transaction Callback" and Kashier "Webhooks" (which publishes a test vector).
/// </summary>
public sealed class PaymentWebhookSignatureTests
{
    private const string PaymobSecret = "paymob_hmac_secret_for_tests";
    private const string SubscriptionId = "7f3c1e0a-6c1f-4b1e-9d57-0d0a3a5a9b11";

    // Values from the sample payload in Paymob's documentation; merchant_order_id set to our reference.
    private static string PaymobBody(
        bool success = true,
        bool pending = false,
        bool isRefunded = false,
        bool isVoided = false,
        int amountCents = 100000) => $$"""
        {
          "type": "TRANSACTION",
          "obj": {
            "id": 192036465,
            "pending": {{Json(pending)}},
            "amount_cents": {{amountCents}},
            "success": {{Json(success)}},
            "is_auth": false,
            "is_capture": false,
            "is_standalone_payment": true,
            "is_voided": {{Json(isVoided)}},
            "is_refunded": {{Json(isRefunded)}},
            "is_3d_secure": true,
            "integration_id": 4097558,
            "has_parent_transaction": false,
            "order": { "id": 217503754, "merchant_order_id": "{{SubscriptionId}}", "currency": "EGP" },
            "created_at": "2024-06-13T11:33:44.592345",
            "currency": "EGP",
            "source_data": { "pan": "2346", "type": "card", "sub_type": "MasterCard", "tenure": null },
            "error_occured": false,
            "owner": 302852,
            "data": { "amount": {{amountCents}} }
          }
        }
        """;

    private static string Json(bool value) => value ? "true" : "false";

    private static PaymobPaymentProviderAdapter Paymob(string hmacSecret = PaymobSecret) =>
        new(
            Refit.RestService.For<IPaymobRefitApi>("https://accept.paymob.com"),
            new PaymobGatewayOptions { BaseUrl = "https://accept.paymob.com", SecretKey = "sk", HmacSecret = hmacSecret },
            "paymob_eg");

    private static string PaymobHmac(string body, string secret = PaymobSecret)
    {
        using var doc = JsonDocument.Parse(body);
        var payload = PaymobPaymentProviderAdapter.BuildTransactionHmacPayload(doc.RootElement.GetProperty("obj"))!;
        return Convert.ToHexStringLower(HMACSHA512.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(payload)));
    }

    private static Dictionary<string, string> Query(string hmac) => new() { ["hmac"] = hmac };

    private static readonly Dictionary<string, string> NoHeaders = [];

    [Fact]
    public void Paymob_HmacPayload_MatchesTheDocumentedConcatenation()
    {
        using var doc = JsonDocument.Parse(PaymobBody());

        var payload = PaymobPaymentProviderAdapter.BuildTransactionHmacPayload(doc.RootElement.GetProperty("obj"));

        // The concatenated string shown in Paymob's worked example for these values.
        Assert.Equal(
            "1000002024-06-13T11:33:44.592345EGPfalsefalse1920364654097558truefalsefalsefalsetruefalse217503754302852false2346MasterCardcardtrue",
            payload);
    }

    [Fact]
    public void Paymob_ValidHmac_IsAcceptedAndReportsPaidAmountAndReference()
    {
        var body = PaymobBody();

        var result = Paymob().VerifyWebhook(body, NoHeaders, Query(PaymobHmac(body).ToUpperInvariant()));

        Assert.True(result.IsValid);
        Assert.Equal("paid", result.Status);
        Assert.Equal(SubscriptionId, result.MerchantReference);
        Assert.Equal("192036465", result.ProviderTransactionId);
        Assert.Equal(1000m, result.Amount);
        Assert.Equal("EGP", result.Currency);
    }

    [Fact]
    public void Paymob_HmacOverTheRawBody_IsRejected()
    {
        var body = PaymobBody();
        var rawBodyHmac = Convert.ToHexStringLower(
            HMACSHA512.HashData(Encoding.UTF8.GetBytes(PaymobSecret), Encoding.UTF8.GetBytes(body)));

        Assert.False(Paymob().VerifyWebhook(body, NoHeaders, Query(rawBodyHmac)).IsValid);
    }

    [Fact]
    public void Paymob_TamperedAmount_WrongSecret_OrMissingHmac_IsRejected()
    {
        var body = PaymobBody();
        var hmac = PaymobHmac(body);

        Assert.False(Paymob().VerifyWebhook(PaymobBody(amountCents: 1), NoHeaders, Query(hmac)).IsValid);
        Assert.False(Paymob("another_secret").VerifyWebhook(body, NoHeaders, Query(hmac)).IsValid);
        Assert.False(Paymob().VerifyWebhook(body, NoHeaders, new Dictionary<string, string>()).IsValid);
        Assert.False(Paymob(string.Empty).VerifyWebhook(body, NoHeaders, Query(hmac)).IsValid);
    }

    [Fact]
    public void Paymob_BodyMissingASignedField_OrNotJson_IsRejected()
    {
        const string noSourceData = """{"obj":{"id":1,"amount_cents":100,"success":true}}""";

        Assert.False(Paymob().VerifyWebhook(noSourceData, NoHeaders, Query("00")).IsValid);
        Assert.False(Paymob().VerifyWebhook("not json", NoHeaders, Query("00")).IsValid);
        Assert.False(Paymob().VerifyWebhook("""{"type":"TRANSACTION"}""", NoHeaders, Query("00")).IsValid);
    }

    [Theory]
    [InlineData(false, false, false, false)]
    [InlineData(true, true, false, false)]
    [InlineData(true, false, true, false)]
    [InlineData(true, false, false, true)]
    public void Paymob_FailedPendingRefundedOrVoided_IsValidButNotPaid(bool success, bool pending, bool isRefunded, bool isVoided)
    {
        var body = PaymobBody(success, pending, isRefunded, isVoided);

        var result = Paymob().VerifyWebhook(body, NoHeaders, Query(PaymobHmac(body)));

        Assert.True(result.IsValid);
        Assert.Equal("failed", result.Status);
    }

    // ---- Kashier ----

    private const string KashierDocApiKey = "11111";
    private const string KashierDocSignature = "9610477b2255b2a8ef84fd89adfaa5f1305ff9c20324205851890f1ea03109f4";

    // The worked example in Kashier's webhook guide; signatureKeys deliberately unsorted here.
    private static string KashierBody(string eventName = "pay", string status = "SUCCESS", string amount = "1") => $$"""
        {
          "event": "{{eventName}}",
          "data": {
            "merchantOrderId": "1653481557813",
            "kashierOrderId": "9ad06b17-755b-4e21-9774-aff3e2726ac9",
            "orderReference": "TEST-ORD-38855",
            "transactionId": "TX-249893963",
            "status": "{{status}}",
            "method": "card",
            "amount": {{amount}},
            "currency": "EGP",
            "transactionResponseCode": "00",
            "channel": "online | e-commerce",
            "transactionResponseMessage": { "en": "Approved" },
            "signatureKeys": ["transactionResponseCode","status","amount","channel","currency","kashierOrderId","merchantOrderId","method","orderReference","transactionId"]
          }
        }
        """;

    private static KashierPaymentProviderAdapter Kashier(string apiKey = KashierDocApiKey) =>
        new(
            Refit.RestService.For<IKashierRefitApi>("https://api.kashier.io"),
            Refit.RestService.For<IKashierFepRefitApi>("https://fep.kashier.io"),
            Options.Create(new PaymentProviderOptions
            {
                KashierEg = new KashierGatewayOptions { BaseUrl = "https://api.kashier.io", ApiKey = apiKey, SecretKey = "sk" },
            }));

    private static string KashierSign(string body, string apiKey = KashierDocApiKey)
    {
        using var doc = JsonDocument.Parse(body);
        var payload = KashierPaymentProviderAdapter.BuildSignaturePayload(doc.RootElement.GetProperty("data"))!;
        return Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(apiKey), Encoding.UTF8.GetBytes(payload)));
    }

    private static Dictionary<string, string> Signature(string value) => new() { ["x-kashier-signature"] = value };

    private static readonly Dictionary<string, string> NoQuery = [];

    [Fact]
    public void Kashier_SignaturePayload_MatchesTheDocumentedString()
    {
        using var doc = JsonDocument.Parse(KashierBody());

        var payload = KashierPaymentProviderAdapter.BuildSignaturePayload(doc.RootElement.GetProperty("data"));

        Assert.Equal(
            "amount=1&channel=online%20%7C%20e-commerce&currency=EGP&kashierOrderId=9ad06b17-755b-4e21-9774-aff3e2726ac9&merchantOrderId=1653481557813&method=card&orderReference=TEST-ORD-38855&status=SUCCESS&transactionId=TX-249893963&transactionResponseCode=00",
            payload);
    }

    [Fact]
    public void Kashier_DocumentedTestVector_IsAccepted()
    {
        var result = Kashier().VerifyWebhook(KashierBody(), Signature(KashierDocSignature.ToUpperInvariant()), NoQuery);

        Assert.True(result.IsValid);
        Assert.Equal("paid", result.Status);
        Assert.Equal("pay", result.EventType);
        Assert.Equal("1653481557813", result.MerchantReference);
        Assert.Equal("TX-249893963", result.ProviderTransactionId);
        Assert.Equal(1m, result.Amount);
        Assert.Equal("EGP", result.Currency);
    }

    [Fact]
    public void Kashier_TamperedAmount_WrongKey_OrMissingHeader_IsRejected()
    {
        Assert.False(Kashier().VerifyWebhook(KashierBody(amount: "999"), Signature(KashierDocSignature), NoQuery).IsValid);
        Assert.False(Kashier("22222").VerifyWebhook(KashierBody(), Signature(KashierDocSignature), NoQuery).IsValid);
        Assert.False(Kashier().VerifyWebhook(KashierBody(), new Dictionary<string, string>(), NoQuery).IsValid);
        Assert.False(Kashier(string.Empty).VerifyWebhook(KashierBody(), Signature(KashierDocSignature), NoQuery).IsValid);
    }

    [Fact]
    public void Kashier_SignatureOverTheRawBody_IsRejected()
    {
        var body = KashierBody();
        var rawBodySignature = Convert.ToHexStringLower(
            HMACSHA256.HashData(Encoding.UTF8.GetBytes(KashierDocApiKey), Encoding.UTF8.GetBytes(body)));

        Assert.False(Kashier().VerifyWebhook(body, Signature(rawBodySignature), NoQuery).IsValid);
    }

    [Theory]
    [InlineData("""{"event":"pay","data":{"amount":1}}""")]
    [InlineData("""{"event":"pay","data":{"amount":1,"signatureKeys":[]}}""")]
    [InlineData("""{"event":"pay","data":{"amount":1,"signatureKeys":["amount","missing"]}}""")]
    [InlineData("""{"event":"pay","data":{"amount":{"x":1},"signatureKeys":["amount"]}}""")]
    [InlineData("""{"event":"pay"}""")]
    [InlineData("not json")]
    public void Kashier_UnsignableBody_IsRejected(string body)
    {
        Assert.False(Kashier().VerifyWebhook(body, Signature(KashierDocSignature), NoQuery).IsValid);
    }

    [Theory]
    [InlineData("pay", "FAILURE")]
    [InlineData("pay", "PENDING")]
    [InlineData("refund", "SUCCESS")]
    [InlineData("void", "SUCCESS")]
    public void Kashier_OnlyASuccessfulPayEvent_IsPaid(string eventName, string status)
    {
        var body = KashierBody(eventName, status);

        var result = Kashier().VerifyWebhook(body, Signature(KashierSign(body)), NoQuery);

        Assert.True(result.IsValid);
        Assert.NotEqual("paid", result.Status);
        Assert.Equal($"{eventName}:{status}".ToLowerInvariant(), result.Status);
    }
}
