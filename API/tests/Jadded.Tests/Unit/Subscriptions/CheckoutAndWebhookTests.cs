using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Features.Subscriptions;
using Jadded.Application.Payments;
using Jadded.Domain.Commons;
using Jadded.Domain.Subscriptions;
using Jadded.Tests.Unit.Discovery;

namespace Jadded.Tests.Unit.Subscriptions;

public sealed class CheckoutAndWebhookTests
{
    private static Task<Response<SubscriptionCheckoutResponse>> CheckoutAsync(
        DiscoveryWorld world,
        FakePaymentProvider provider,
        string? planCode,
        string? providerName,
        PaymentOptionsReader? options = null) =>
        new CreateSubscriptionCheckoutHandler(
                world.Db,
                new DiscoveryTestUser(world.Individual.Id),
                options ?? SubscriptionTestKit.PaymentOptions(new FakeAppSettingsStore(), paymob: true, kashier: true),
                provider,
                Options.Create(new PublicWebOptions { BaseUrl = "https://web.jadded.test/" }),
                world.Clock,
                SubscriptionTestKit.PaidSettings(),
                NullLogger<CreateSubscriptionCheckoutHandler>.Instance)
            .Handle(new CreateSubscriptionCheckoutRequest(planCode, providerName), CancellationToken.None);

    private static Task<Response<PaymentWebhookAck>> WebhookAsync(
        DiscoveryWorld world,
        FakePaymentProvider provider,
        RecordingSubscriptionNotifier notifier,
        string providerName = "paymob",
        PaymentOptionsReader? options = null) =>
        new ProcessPaymentWebhookHandler(
                world.Db,
                options ?? SubscriptionTestKit.PaymentOptions(new FakeAppSettingsStore(), paymob: true, kashier: true),
                provider,
                SubscriptionTestKit.Activator(world.Db, notifier, world.Clock),
                NullLogger<ProcessPaymentWebhookHandler>.Instance)
            .Handle(
                new ProcessPaymentWebhookRequest(providerName, "{}", new Dictionary<string, string>(), new Dictionary<string, string>()),
                CancellationToken.None);

    private static WebhookVerificationResult Paid(Guid subscriptionId, decimal amount, string tx = "tx-900", string? currency = "EGP", string status = "paid") =>
        new(true, "payment.succeeded", tx, subscriptionId.ToString(), status, amount, currency);

    [Fact]
    public async Task Checkout_CreatesPendingSubscriptionAtThePlanPrice_AndCancelsOlderOnlineAttempts()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var provider = new FakePaymentProvider();

        var first = await CheckoutAsync(world, provider, " Home_Refresh ", "paymob");
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(SubscriptionPaymentMethods.Paymob, first.Data!.Provider);
        Assert.Equal($"https://pay.example/{first.Data.SubscriptionId}", first.Data.CheckoutUrl);

        var request = Assert.Single(provider.Checkouts);
        Assert.Equal(first.Data.SubscriptionId.ToString(), request.ReferenceId);
        Assert.Equal(150m, request.Amount);
        Assert.Equal("EGP", request.Currency);
        Assert.Equal($"https://web.jadded.test/subscription/callback?subscriptionId={first.Data.SubscriptionId}", request.CallbackUrl);
        Assert.Equal("paymob_eg", provider.ResolvedKeys[0]);

        // A manual proof in review is not an "online" attempt and must survive a new checkout.
        var manual = SubscriptionTestKit.AddSubscription(
            db, world.Individual.Id, world.ProPlan, SubscriptionStatuses.PendingPayment, world.Now, world.Now.AddDays(30), SubscriptionPaymentMethods.InstaPay);
        await db.SaveChangesAsync();

        var second = await CheckoutAsync(world, provider, SubscriptionPlanCodes.FullMove, "Kashier");
        Assert.True(second.Succeeded);
        Assert.Equal("kashier_eg", provider.ResolvedKeys[1]);

        var rows = await db.UserSubscriptions.Where(s => s.UserId == world.Individual.Id).ToListAsync();
        Assert.Equal(SubscriptionStatuses.Cancelled, rows.Single(r => r.Id == first.Data.SubscriptionId).Status);
        Assert.Equal(SubscriptionStatuses.PendingPayment, rows.Single(r => r.Id == manual.Id).Status);
        var latest = rows.Single(r => r.Id == second.Data!.SubscriptionId);
        Assert.Equal(SubscriptionStatuses.PendingPayment, latest.Status);
        Assert.Equal(SubscriptionPaymentMethods.Kashier, latest.PaymentMethod);
        Assert.Equal(450m, latest.AmountEgp);
        Assert.Null(latest.ActivatedAt);
    }

    [Fact]
    public async Task Checkout_Errors_PlanProviderAndGatewayFailures()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var provider = new FakePaymentProvider();

        var unknownProvider = await CheckoutAsync(world, provider, SubscriptionPlanCodes.HomeRefresh, "stripe");
        Assert.Equal(HttpStatusCode.UnprocessableEntity, unknownProvider.StatusCode);
        Assert.Equal(ApiErrorCodes.ValidationError, unknownProvider.ErrorCode);

        var unknownPlan = await CheckoutAsync(world, provider, "platinum", "Paymob");
        Assert.Equal(HttpStatusCode.NotFound, unknownPlan.StatusCode);
        Assert.Equal(ApiErrorCodes.PlanNotFound, unknownPlan.ErrorCode);

        var starter = await CheckoutAsync(world, provider, SubscriptionPlanCodes.Starter, "Paymob");
        Assert.Equal(HttpStatusCode.UnprocessableEntity, starter.StatusCode);
        Assert.Equal(ApiErrorCodes.PlanNotPurchasable, starter.ErrorCode);

        EffectivePlanAndActivationTests.Plan(world, SubscriptionPlanCodes.FullMove).IsActive = false;
        await db.SaveChangesAsync();
        Assert.Equal(ApiErrorCodes.PlanNotPurchasable, (await CheckoutAsync(world, provider, SubscriptionPlanCodes.FullMove, "Paymob")).ErrorCode);

        // Kashier has no keys in this deployment.
        var paymobOnly = SubscriptionTestKit.PaymentOptions(new FakeAppSettingsStore(), paymob: true);
        var unavailable = await CheckoutAsync(world, provider, SubscriptionPlanCodes.HomeRefresh, "Kashier", paymobOnly);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, unavailable.StatusCode);
        Assert.Equal(ApiErrorCodes.PaymentProviderUnavailable, unavailable.ErrorCode);
        Assert.Empty(provider.Checkouts);
        Assert.Empty(await db.UserSubscriptions.Where(s => s.UserId == world.Individual.Id).ToListAsync());

        // Provider refused / unknown outcome -> 502 and the row does not stay pending.
        provider.OnCheckout = r => new CreateCheckoutResult(false, "fake", r.ReferenceId, null, null, ApiErrorCodes.PaymentFailed, "refused", OutcomeUnknown: true);
        var failed = await CheckoutAsync(world, provider, SubscriptionPlanCodes.HomeRefresh, "Paymob");
        Assert.Equal(HttpStatusCode.BadGateway, failed.StatusCode);
        Assert.Equal(ApiErrorCodes.PaymentFailed, failed.ErrorCode);
        Assert.Equal(SubscriptionStatuses.Cancelled, (await db.UserSubscriptions.SingleAsync(s => s.UserId == world.Individual.Id)).Status);
    }

    [Fact]
    public void PaymentOptions_ListOnlyConfiguredProviders_AndTheStubAsPaymobWhereTestToolsAllowIt()
    {
        var settings = new FakeAppSettingsStore();
        Assert.Empty(SubscriptionTestKit.PaymentOptions(settings).OnlineProviders());
        Assert.Equal(["Kashier"], SubscriptionTestKit.PaymentOptions(settings, kashier: true).OnlineProviders());
        Assert.Equal(["Paymob", "Kashier"], SubscriptionTestKit.PaymentOptions(settings, paymob: true, kashier: true).OnlineProviders());
        Assert.Equal(["Paymob"], SubscriptionTestKit.PaymentOptions(settings, useStub: true, testTools: true).OnlineProviders());
        Assert.Empty(SubscriptionTestKit.PaymentOptions(settings, useStub: true, testTools: false).OnlineProviders());
    }

    [Fact]
    public async Task GetPaymentOptions_OffersOnlyManualMethodsWithReceiverDetails()
    {
        var settings = new FakeAppSettingsStore().With(SubscriptionSettingKeys.VodafoneCashNumber, " 01000000000 ");
        var response = await new GetPaymentOptionsHandler(SubscriptionTestKit.PaymentOptions(settings, paymob: true))
            .Handle(new GetPaymentOptionsRequest(), CancellationToken.None);

        Assert.Equal(["Paymob"], response.Data!.OnlineProviders);
        Assert.Equal(["VodafoneCash"], response.Data.Manual.Methods);
        Assert.Equal("01000000000", response.Data.Manual.VodafoneCashNumber);
        Assert.Equal(string.Empty, response.Data.Manual.InstaPayAddress);
        Assert.Equal("Within 2–12 hours", response.Data.Manual.ReviewSlaTextEn);
    }

    [Fact]
    public async Task Webhook_InvalidSignature_Returns401AndActivatesNothing()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var provider = new FakePaymentProvider();
        var notifier = new RecordingSubscriptionNotifier();
        var checkout = await CheckoutAsync(world, provider, SubscriptionPlanCodes.HomeRefresh, "Paymob");

        provider.Webhook = Paid(checkout.Data!.SubscriptionId, 150m) with { IsValid = false };
        var response = await WebhookAsync(world, provider, notifier);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(ApiErrorCodes.WebhookSignatureInvalid, response.ErrorCode);
        Assert.Equal(SubscriptionStatuses.PendingPayment, (await db.UserSubscriptions.SingleAsync(s => s.Id == checkout.Data.SubscriptionId)).Status);
        Assert.Empty(notifier.Sent);

        // A provider with no keys cannot have signed anything either.
        var none = SubscriptionTestKit.PaymentOptions(new FakeAppSettingsStore());
        Assert.Equal(HttpStatusCode.Unauthorized, (await WebhookAsync(world, provider, notifier, "kashier", none)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await WebhookAsync(world, provider, notifier, "stripe")).StatusCode);
    }

    [Fact]
    public async Task Webhook_Paid_ActivatesStoresTransaction_AndAReplayIsANoOp()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var provider = new FakePaymentProvider();
        var notifier = new RecordingSubscriptionNotifier();
        var checkout = await CheckoutAsync(world, provider, SubscriptionPlanCodes.HomeRefresh, "Paymob");
        provider.Webhook = Paid(checkout.Data!.SubscriptionId, 150m);

        var first = await WebhookAsync(world, provider, notifier);
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.True(first.Data!.Received);

        var subscription = await db.UserSubscriptions.SingleAsync(s => s.Id == checkout.Data.SubscriptionId);
        Assert.Equal(SubscriptionStatuses.Active, subscription.Status);
        Assert.Equal("tx-900", subscription.ExternalTransactionId);
        Assert.Equal(world.Now.AddDays(30), subscription.EndsAt);

        world.Clock.Advance(TimeSpan.FromHours(5));
        var replay = await WebhookAsync(world, provider, notifier);
        Assert.Equal(HttpStatusCode.OK, replay.StatusCode);
        Assert.Equal(world.Now.AddHours(-5).AddDays(30), subscription.EndsAt);
        Assert.Single(notifier.Sent);
        Assert.Equal(1, await db.AuditLogs.CountAsync(a => a.Action == "SUBSCRIPTION_ACTIVATED"));
    }

    [Fact]
    public async Task Webhook_AmountOrCurrencyMismatch_FailedStatus_UnknownReference_Acknowledge200WithoutActivating()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var provider = new FakePaymentProvider();
        var notifier = new RecordingSubscriptionNotifier();
        var checkout = await CheckoutAsync(world, provider, SubscriptionPlanCodes.HomeRefresh, "Paymob");
        var id = checkout.Data!.SubscriptionId;

        foreach (var webhook in new[]
                 {
                     Paid(id, 149.99m),
                     Paid(id, 150m, currency: "USD"),
                     Paid(id, 150m) with { Amount = null },
                     Paid(id, 150m, status: "failed"),
                     Paid(Guid.NewGuid(), 150m),
                     Paid(id, 150m) with { MerchantReference = "not-a-guid" },
                 })
        {
            provider.Webhook = webhook;
            var response = await WebhookAsync(world, provider, notifier);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }

        // Signed by Kashier but the subscription was opened with Paymob.
        provider.Webhook = Paid(id, 150m);
        Assert.Equal(HttpStatusCode.OK, (await WebhookAsync(world, provider, notifier, "kashier")).StatusCode);

        Assert.Equal(SubscriptionStatuses.PendingPayment, (await db.UserSubscriptions.SingleAsync(s => s.Id == id)).Status);
        Assert.Empty(notifier.Sent);

        // The transaction that already paid for another subscription cannot pay for this one.
        var other = SubscriptionTestKit.AddSubscription(db, world.Merchant.Id, world.ProPlan, SubscriptionStatuses.Active, world.Now, world.Now.AddDays(30));
        other.ExternalTransactionId = "tx-900";
        await db.SaveChangesAsync();
        Assert.Equal(HttpStatusCode.OK, (await WebhookAsync(world, provider, notifier)).StatusCode);
        Assert.Equal(SubscriptionStatuses.PendingPayment, (await db.UserSubscriptions.SingleAsync(s => s.Id == id)).Status);

        // Paying more than the price (or with no currency reported) still activates.
        provider.Webhook = Paid(id, 200m, tx: "tx-901", currency: null);
        await WebhookAsync(world, provider, notifier);
        Assert.Equal(SubscriptionStatuses.Active, (await db.UserSubscriptions.SingleAsync(s => s.Id == id)).Status);
    }

    [Fact]
    public async Task GetSubscription_IsOwnOnly_AndReportsAnEndedWindowAsExpired()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var mine = await db.UserSubscriptions.SingleAsync(s => s.UserId == world.ProSeller.Id);

        Task<Response<SubscriptionStatusDto>> Get(Guid userId, Guid id) =>
            new GetSubscriptionHandler(db, new DiscoveryTestUser(userId), world.Clock).Handle(new GetSubscriptionRequest(id), CancellationToken.None);

        var own = await Get(world.ProSeller.Id, mine.Id);
        Assert.Equal(SubscriptionStatuses.Active, own.Data!.Status);
        Assert.Equal(SubscriptionPlanCodes.ProUnlimited, own.Data.PlanCode);
        Assert.Equal(SubscriptionPaymentMethods.Paymob, own.Data.PaymentMethod);

        var foreign = await Get(world.Buyer.Id, mine.Id);
        Assert.Equal(HttpStatusCode.NotFound, foreign.StatusCode);
        Assert.Equal(ApiErrorCodes.SubscriptionNotFound, foreign.ErrorCode);

        world.Clock.Advance(TimeSpan.FromDays(26));
        Assert.Equal(SubscriptionStatuses.Expired, (await Get(world.ProSeller.Id, mine.Id)).Data!.Status);
    }
}
