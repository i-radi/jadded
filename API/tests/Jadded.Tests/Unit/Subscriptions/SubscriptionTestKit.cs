using System.Text.Json;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Subscriptions;
using Jadded.Application.Files;
using Jadded.Application.Integrations;
using Jadded.Application.Notifications;
using Jadded.Application.Payments;
using Jadded.Domain.Subscriptions;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Subscriptions;

internal sealed class FakeAppSettingsStore : IAppSettingsStore
{
    private readonly Dictionary<string, string> _values = new(StringComparer.Ordinal);

    public Task<string?> GetRawAsync(string key, CancellationToken ct = default) =>
        Task.FromResult(_values.GetValueOrDefault(key));

    public async Task<T?> GetAsync<T>(string key, CancellationToken ct = default) =>
        await GetRawAsync(key, ct) is { } raw ? JsonSerializer.Deserialize<T>(raw) : default;

    public Task SetAsync<T>(string key, T value, CancellationToken ct = default)
    {
        _values[key] = JsonSerializer.Serialize(value);
        return Task.CompletedTask;
    }

    public FakeAppSettingsStore With<T>(string key, T value)
    {
        _values[key] = JsonSerializer.Serialize(new Dictionary<string, T> { ["value"] = value });
        return this;
    }

    public FakeAppSettingsStore WithRaw(string key, string json)
    {
        _values[key] = json;
        return this;
    }
}

internal sealed class RecordingSubscriptionNotifier : ISubscriptionNotificationDispatcher
{
    public List<(string Type, Guid UserId, Guid SubscriptionId, string? Detail)> Sent { get; } = [];

    public Task NotifyActivatedAsync(Guid userId, Guid subscriptionId, string planNameAr, string planNameEn, DateTime endsAt, CancellationToken cancellationToken)
    {
        Sent.Add((SubscriptionPushTypes.Activated, userId, subscriptionId, planNameEn));
        return Task.CompletedTask;
    }

    public Task NotifyPaymentProofRejectedAsync(Guid userId, Guid subscriptionId, string reason, CancellationToken cancellationToken)
    {
        Sent.Add((SubscriptionPushTypes.PaymentProofRejected, userId, subscriptionId, reason));
        return Task.CompletedTask;
    }

    public Task NotifyExpiringAsync(Guid userId, Guid subscriptionId, string planNameAr, string planNameEn, DateTime endsAt, CancellationToken cancellationToken)
    {
        Sent.Add((SubscriptionPushTypes.Expiring, userId, subscriptionId, planNameEn));
        return Task.CompletedTask;
    }

    public Task NotifyExpiredAsync(Guid userId, Guid subscriptionId, string planNameAr, string planNameEn, CancellationToken cancellationToken)
    {
        Sent.Add((SubscriptionPushTypes.Expired, userId, subscriptionId, planNameEn));
        return Task.CompletedTask;
    }
}

internal sealed class FakePushSender : IPushSender
{
    public List<PushMessage> Sent { get; } = [];
    public HashSet<string> InvalidTokens { get; } = new(StringComparer.Ordinal);

    public Task<IReadOnlyCollection<string>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken ct = default)
    {
        Sent.AddRange(messages);
        IReadOnlyCollection<string> invalid = messages.Select(m => m.Token).Where(InvalidTokens.Contains).ToList();
        return Task.FromResult(invalid);
    }
}

internal sealed class RecordingEmailSender : IEmailSender
{
    public List<EmailMessage> Sent { get; } = [];

    public Task SendAsync(EmailMessage message, CancellationToken ct = default)
    {
        Sent.Add(message);
        return Task.CompletedTask;
    }

    public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default) =>
        Task.CompletedTask;
}

internal sealed class FakeHeaderAccessor(string? acceptLanguage = null) : IRequestHeaderAccessor
{
    public string? GetHeader(string name) => name == "Accept-Language" ? acceptLanguage : null;
    public void SetResponseHeader(string name, string value) { }
}

internal sealed class FakeFileStorage : IFileStorage
{
    public Dictionary<string, byte[]> Files { get; } = new(StringComparer.Ordinal);
    public string? PublicBaseUrl { get; set; }

    public async Task<string> SaveAsync(string key, Stream content, string contentType, CancellationToken cancellationToken = default)
    {
        using var copy = new MemoryStream();
        await content.CopyToAsync(copy, cancellationToken);
        Files[key] = copy.ToArray();
        return key;
    }

    public Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken = default) =>
        Task.FromResult<Stream?>(Files.TryGetValue(key, out var bytes) ? new MemoryStream(bytes) : null);

    public Task DeleteAsync(string key, CancellationToken cancellationToken = default)
    {
        Files.Remove(key);
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<string>> ListKeysAsync(string prefix, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<string>>([]);

    public UploadTicket? CreatePresignedUpload(string key, string contentType, TimeSpan lifetime) => null;
    public string? CreatePresignedDownload(string key, TimeSpan lifetime) => null;
    public string? GetPublicUrl(string key) => PublicBaseUrl is null ? null : $"{PublicBaseUrl}/{key}";
}

/// <summary>A provider whose checkout result and webhook verification the test controls.</summary>
internal sealed class FakePaymentProvider : IPaymentProvider, IPaymentProviderResolver
{
    public string ProviderCode => "fake";
    public List<CreateCheckoutRequest> Checkouts { get; } = [];
    public List<string> ResolvedKeys { get; } = [];
    public Func<CreateCheckoutRequest, CreateCheckoutResult> OnCheckout { get; set; } =
        r => new CreateCheckoutResult(true, "fake", "prov-ref", $"https://pay.example/{r.ReferenceId}", null, null, null);
    public WebhookVerificationResult Webhook { get; set; } = new(false, null, null, null, null, null, null);

    public IPaymentProvider Resolve(string? providerCodeOrCountry = null)
    {
        ResolvedKeys.Add(providerCodeOrCountry ?? string.Empty);
        return this;
    }

    public Task<CreateCheckoutResult> CreateCheckoutAsync(CreateCheckoutRequest request, CancellationToken ct = default)
    {
        Checkouts.Add(request);
        return Task.FromResult(OnCheckout(request));
    }

    public Task<RefundPaymentResult> RefundAsync(RefundPaymentRequest request, CancellationToken ct = default) =>
        Task.FromResult(new RefundPaymentResult(false, "fake", null, null, null));

    public WebhookVerificationResult VerifyWebhook(string rawBody, IReadOnlyDictionary<string, string> headers, IReadOnlyDictionary<string, string> query) =>
        Webhook;
}

internal sealed class FakeWhatsappGateway : IWhatsappGateway
{
    public List<(string Phone, string Template, string Language, string Code)> Templates { get; } = [];
    public bool Succeeds { get; set; } = true;

    public Task<WhatsappSendResult> SendTextAsync(WhatsappAccount account, string recipientPhone, string text, CancellationToken ct = default) =>
        Task.FromResult(new WhatsappSendResult(Succeeds));

    public Task<WhatsappSendResult> SendAuthenticationTemplateAsync(
        WhatsappAccount account,
        string recipientPhone,
        string templateName,
        string languageCode,
        string code,
        CancellationToken ct = default)
    {
        Templates.Add((recipientPhone, templateName, languageCode, code));
        return Task.FromResult(new WhatsappSendResult(Succeeds, Error: Succeeds ? null : "template rejected"));
    }
}

internal static class SubscriptionTestKit
{
    /// <summary>
    /// Settings for tests of the paid-plan behaviour. The free base is set to 1 so it never lifts the plan
    /// limits those tests assert (starter allows 1).
    /// </summary>
    public static FakeAppSettingsStore PaidSettings() =>
        new FakeAppSettingsStore()
            .With(LaunchSettings.PaidPlansEnabledKey, true)
            .With(LaunchSettings.FreeLimitIndividualKey, 1)
            .With(LaunchSettings.FreeLimitMerchantKey, 1);

    public static EffectivePlanResolver Resolver(ApplicationDBContext db, IAppSettingsStore? settings = null, TimeProvider? clock = null) =>
        new(db, settings ?? PaidSettings(), clock ?? TimeProvider.System);

    public static ISellerQuotaProvider QuotaProvider(ApplicationDBContext db, IAppSettingsStore? settings = null, TimeProvider? clock = null) =>
        new DefaultSellerQuotaProvider(Resolver(db, settings, clock));

    public static SubscriptionActivator Activator(ApplicationDBContext db, ISubscriptionNotificationDispatcher notifier, TimeProvider clock) =>
        new(db, notifier, clock);

    /// <summary>Payment options with Paymob and/or Kashier configured (dummy values) and the given Admin settings.</summary>
    public static PaymentOptionsReader PaymentOptions(
        IAppSettingsStore settings,
        bool paymob = false,
        bool kashier = false,
        bool useStub = false,
        bool testTools = false)
    {
        var options = new PaymentProviderOptions { UseStubWhenUnconfigured = useStub };
        if (paymob)
        {
            options.PaymobEg.SecretKey = "test-secret";
        }

        if (kashier)
        {
            options.KashierEg.SecretKey = "test-secret";
            options.KashierEg.ApiKey = "test-api-key";
        }

        return new PaymentOptionsReader(settings, Options.Create(options), Options.Create(new TestToolsOptions { Enabled = testTools }));
    }

    public static FakeAppSettingsStore ManualSettings() =>
        new FakeAppSettingsStore()
            .With(SubscriptionSettingKeys.InstaPayAddress, "jadded@instapay")
            .With(SubscriptionSettingKeys.InstaPayBeneficiary, "Jadded LLC");

    public static UserSubscription AddSubscription(
        ApplicationDBContext db,
        Guid userId,
        SubscriptionPlan plan,
        string status,
        DateTime startsAt,
        DateTime endsAt,
        string method = SubscriptionPaymentMethods.Paymob)
    {
        var subscription = new UserSubscription
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            PlanId = plan.Id,
            Status = status,
            StartsAt = startsAt,
            EndsAt = endsAt,
            PaymentMethod = method,
            AmountEgp = plan.MonthlyPriceEgp,
            ActivatedAt = status == SubscriptionStatuses.PendingPayment ? null : startsAt,
            CreatedAt = startsAt,
            UpdatedAt = startsAt,
        };
        db.UserSubscriptions.Add(subscription);
        return subscription;
    }
}
