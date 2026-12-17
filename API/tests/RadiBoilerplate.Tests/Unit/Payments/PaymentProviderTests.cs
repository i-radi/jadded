using System.Net;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using Polly.Timeout;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Payments;
using RadiBoilerplate.Infrastructure.Http;
using RadiBoilerplate.Infrastructure.Payments;

namespace RadiBoilerplate.Tests.Unit.Payments;

public sealed class PaymentProviderTests
{
    [Fact]
    public async Task StubPaymentProvider_SucceedsWhenTestToolsEnabledAndVerifiesHmacWebhook()
    {
        var opts = Options.Create(new PaymentProviderOptions
        {
            DefaultProvider = "stub",
            UseStubWhenUnconfigured = true,
            StubWebhookSecret = "whsec_test_123",
        });
        var adapter = new StubPaymentProviderAdapter(opts, Options.Create(new TestToolsOptions { Enabled = true }));

        var checkout = await adapter.CreateCheckoutAsync(new CreateCheckoutRequest(
            "ORD-100",
            199.50m,
            "USD",
            "user@example.com",
            "Radi User",
            null,
            "https://app.example.com/callback"));

        Assert.True(checkout.Succeeded);
        Assert.Equal("stub", checkout.ProviderCode);
        Assert.NotNull(checkout.CheckoutUrl);

        var body = """{"eventType":"payment.succeeded","transactionId":"tx_1","referenceId":"ORD-100","status":"paid","amount":199.50,"currency":"USD"}""";
        var validSig = Convert.ToHexStringLower(
            HMACSHA256.HashData(Encoding.UTF8.GetBytes("whsec_test_123"), Encoding.UTF8.GetBytes(body)));

        var verified = adapter.VerifyWebhook(
            body,
            new Dictionary<string, string> { ["X-Stub-Signature"] = validSig },
            new Dictionary<string, string>());
        Assert.True(verified.IsValid);
        Assert.Equal("ORD-100", verified.MerchantReference);

        var rejected = adapter.VerifyWebhook(
            body,
            new Dictionary<string, string> { ["X-Stub-Signature"] = "bad_sig" },
            new Dictionary<string, string>());
        Assert.False(rejected.IsValid);
    }

    [Fact]
    public void PaymentHttpOutcome_ClassifiesTimeoutAsNoResponseAnd400AsDefinitiveRefusal()
    {
        Assert.True(PaymentHttpOutcome.IsNoResponse(new TimeoutRejectedException("timeout"), CancellationToken.None));
        Assert.True(PaymentHttpOutcome.IsNoResponse(new HttpRequestException("conn reset"), CancellationToken.None));
        Assert.True(PaymentHttpOutcome.IsDefinitiveRefusal(HttpStatusCode.BadRequest));
        Assert.False(PaymentHttpOutcome.IsDefinitiveRefusal(HttpStatusCode.RequestTimeout));
        Assert.False(PaymentHttpOutcome.IsDefinitiveRefusal(HttpStatusCode.BadGateway));
    }

    [Fact]
    public void PaymentProviderResolver_BlocksStubWhenTestToolsDisabled()
    {
        var opts = Options.Create(new PaymentProviderOptions
        {
            DefaultProvider = "stub",
            UseStubWhenUnconfigured = true,
        });
        var testToolsOff = Options.Create(new TestToolsOptions { Enabled = false });
        var paymobApi = Refit.RestService.For<IPaymobRefitApi>("https://accept.paymob.com");
        var kashierApi = Refit.RestService.For<IKashierRefitApi>("https://api.kashier.io");
        var kashierFep = Refit.RestService.For<IKashierFepRefitApi>("https://fep.kashier.io");
        var moyasarApi = Refit.RestService.For<IMoyasarRefitApi>("https://api.moyasar.com");

        IPaymentProviderResolver resolver = new PaymentProviderResolver(
            opts,
            testToolsOff,
            new PaymobPaymentProviderAdapter(paymobApi, opts.Value.PaymobEg, "paymob_eg"),
            new PaymobPaymentProviderAdapter(paymobApi, opts.Value.PaymobKsa, "paymob_ksa"),
            new KashierPaymentProviderAdapter(kashierApi, kashierFep, opts),
            new MoyasarPaymentProviderAdapter(moyasarApi, opts),
            new StubPaymentProviderAdapter(opts, testToolsOff),
            new PaymobSendPayoutAdapter(paymobApi, opts.Value.PaymobEg, "paymob_eg"),
            new PaymobSendPayoutAdapter(paymobApi, opts.Value.PaymobKsa, "paymob_ksa"),
            new StubPayoutProviderAdapter(testToolsOff));

        Assert.Throws<InvalidOperationException>(() => resolver.Resolve("stub"));
    }
}
